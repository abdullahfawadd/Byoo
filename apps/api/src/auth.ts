import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { NEON_AUTH_SESSION_COOKIE_NAME, NEON_AUTH_SESSION_DATA_COOKIE_NAME } from "@neon/auth/server";
import { db, redis, secret, hours, type Tx } from "./db.js";
import { check, actor, audit, digest } from "./http.js";
import type { Session, User } from "./generated/prisma/client.js";

import { emailSchema, issueCode, otpProvider, sendEmailCode } from "./email-otp.js";
import { otpLifetimeSeconds } from "./sign-in-email.js";
import { managedOtp, passwordBody, passwordIdentity, signupBody } from "./neon-password.js";
import { verifiedGoogleIdentity } from "./neon-google.js";
import { enforceRateLimit, rateLimit } from "./rate-limit.js";

export const publicUser=(u:User)=>({id:u.id,phone:u.phone,email:u.email,name:u.name,sector:u.sector,role:u.role,preferences:u.preferences,profileComplete:!!(u.name&&u.sector)});
const key=()=>new TextEncoder().encode(secret());
// Keyed tags cover short-lived, attempt-limited challenges and opaque identifiers.
// User passwords are sent to Managed Better Auth and are never stored by Byoo.
export const hmac=(v:string)=>createHmac("sha256",secret()).update(v).digest("hex");
const uuid=z.string().uuid();
const cookieOptions=()=>({httpOnly:true,secure:process.env.NODE_ENV==="production" || process.env.COOKIE_SECURE==="true",sameSite:"strict" as const,path:"/"});
export function cookies(req: Pick<Request, "headers">): Record<string, string> {
  // Signed provider cookie values can include base64 padding.
  return Object.fromEntries((req.headers.cookie ?? "").split(";").flatMap(part => {
    const pair = part.trim();
    const split = pair.indexOf("=");
    return split > 0 ? [[pair.slice(0, split), pair.slice(split + 1)]] : [];
  }));
}
export function allowedOrigins() {
  const production = process.env.NODE_ENV === "production";
  const configured = process.env.TRUSTED_ORIGINS ?? (production ? "" : "http://localhost:3000,http://localhost:3001");
  return configured.split(",").map(origin=>origin.trim()).filter(origin=>{
    if (!URL.canParse(origin)) return false;
    const parsed = new URL(origin);
    return parsed.origin === origin && (parsed.protocol === "https:" || (!production && parsed.protocol === "http:"));
  });
}
const validBrowserWrite=(req:Request,csrf:string)=> req.header("X-CSRF-Token")===csrf || allowedOrigins().includes(req.header("Origin")??"");
const opts={algorithms:["HS256"],issuer:"byoo",audience:"byoo-api"};
export async function authenticate(req:Request,res:Response,next:NextFunction) {
  const bearer=req.header("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const jwt=bearer??cookies(req).byoo_session;
  if (!jwt) return next();
  try {
    const {payload}=await jwtVerify(jwt,key(),opts);
    const session=await db.session.findUnique({where:{id:String(payload.sid)},include:{user:true}});
    if(session && session.expiresAt>new Date() && session.userId===payload.sub && (bearer?session.surface==="mobile":session.surface==="web")){
      req.actor={user:session.user,sessionId:session.id,surface:session.surface,csrf:session.csrf};
      if(!bearer && !["GET","HEAD","OPTIONS"].includes(req.method)) {
        check(validBrowserWrite(req,session.csrf),403,"CSRF_REQUIRED","Refresh your session before submitting this action.");
      }
      if(!bearer) res.setHeader("X-CSRF-Token",session.csrf);
    }
  } catch(err) {
    if(!(err instanceof Error && "code" in err && typeof err.code==="string" && (err.code.startsWith("ERR_JWT_") || err.code.startsWith("ERR_JWS_") || err.code.startsWith("ERR_JOSE_")))) return next(err);
  }
  next();
}
async function issue(res:Response,session:Session,user:User,refreshToken:string) {
  const accessToken=await new SignJWT({sid:session.id}).setProtectedHeader({alg:"HS256"}).setSubject(user.id).setIssuer("byoo").setAudience("byoo-api").setIssuedAt().setExpirationTime("15m").sign(key());
  if(session.surface==="mobile") return {user:publicUser(user),accessToken,refreshToken};
  res.cookie("byoo_session",accessToken,{...cookieOptions(),maxAge:15*60_000});
  res.cookie("byoo_refresh",refreshToken,{...cookieOptions(),maxAge:hours(24*7)});
  res.cookie("byoo_csrf",session.csrf,{...cookieOptions(),httpOnly:false,maxAge:hours(24*7)});
  res.setHeader("X-CSRF-Token",session.csrf);
  return {user:publicUser(user)};
}
const issueOtp=`
if redis.call('EXISTS',KEYS[1])==1 then return 'LOCKED' end
if redis.call('SET',KEYS[2],'1','EX',30,'NX')==false then return 'RESEND' end
local previous=redis.call('GET',KEYS[3])
local subject=ARGV[4]
if previous then
 if previous==ARGV[5] and subject=='' then subject=redis.call('GET','byoo:link:'..previous) or '' end
 redis.call('DEL','byoo:challenge:'..previous,'byoo:link:'..previous)
end
redis.call('SET',KEYS[3],ARGV[1],'EX',ARGV[3])
redis.call('SET',KEYS[4],ARGV[2],'EX',ARGV[3])
if subject~='' then redis.call('SET',KEYS[5],subject,'EX',ARGV[3]) end
return 'OK'`;
const verifyOtp=`
if redis.call('EXISTS',KEYS[1])==1 then return 'LOCKED' end
if redis.call('GET',KEYS[3])~=ARGV[1] then return 'INVALID' end
local expected=redis.call('GET',KEYS[2])
if not expected then return 'INVALID' end
if expected~=ARGV[2] then
 local n=redis.call('INCR',KEYS[4]); if n==1 then redis.call('EXPIRE',KEYS[4],900) end
 if n>=3 then redis.call('SET',KEYS[1],'1','EX',900); redis.call('DEL',KEYS[2],KEYS[4]); return 'LOCKED' end
 return 'INVALID'
end
local subject=redis.call('GET',KEYS[5]) or ''
redis.call('DEL',KEYS[2],KEYS[3],KEYS[4],KEYS[5]); return 'OK:'..subject`;

export const authRoutes=Router();
async function requestCode(email:string,subject="",previous=""){
  const challengeId=randomUUID();
  const provider=otpProvider();
  const code=issueCode(provider);
  const p=hmac(email);
  const challengeKey="byoo:challenge:"+challengeId;
  const activeKey="byoo:active:"+p;
  const cooldownKey="byoo:resend:"+p;
  const linkKey="byoo:link:"+challengeId;
  const result=await redis.eval(issueOtp,5,"byoo:lock:"+p,cooldownKey,activeKey,challengeKey,linkKey,challengeId,hmac(challengeId+email+code),otpLifetimeSeconds,subject,previous);
  check(result==="OK",429,result==="RESEND"?"OTP_RESEND_LIMIT":"OTP_LOCKED","Please wait before requesting another code.");
  if (provider === "resend") {
    try { await sendEmailCode(email,code,challengeId); }
    catch (error) {
      await redis.eval("if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1],KEYS[2],KEYS[3]) end return 0",
        3,activeKey,challengeKey,linkKey,challengeId);
      throw error;
    }
  }
  return {challengeId,expiresIn:otpLifetimeSeconds,resendAfter:30};
}
// Neon may withhold a signup session until its own mailbox challenge succeeds.
async function managedChallenge(email:string,send:boolean,res:Response){
  await enforceRateLimit(res,"managed-code",email,1,30);
  if(send)await managedOtp("send-verification-otp",{email,type:"email-verification"});
  const challengeId=randomUUID();
  await redis.set("byoo:managed:"+hmac(email),challengeId,"EX",otpLifetimeSeconds);
  return {challengeId,expiresIn:otpLifetimeSeconds,resendAfter:30};
}
authRoutes.post("/auth/request-otp",rateLimit("email-code-request",60),async(req,res)=>{
  const {email,previousChallengeId}=z.object({email:emailSchema,previousChallengeId:uuid.optional()}).parse(req.body);
  if(previousChallengeId && await redis.get("byoo:managed:"+hmac(email))===previousChallengeId){
    res.json(await managedChallenge(email,true,res));return;
  }
  res.json(await requestCode(email,"",previousChallengeId));
});
async function completeLogin(res:Response,client:"web"|"mobile",resolveUser:(tx:Tx)=>Promise<User>,method:string){
  const refresh=randomBytes(48).toString("base64url");
  const {user,session}=await db.$transaction(async tx=>{
    const user=await resolveUser(tx);
    const session=await tx.session.create({data:{userId:user.id,surface:client,csrf:randomBytes(24).toString("hex"),refreshHash:digest(refresh),expiresAt:new Date(Date.now()+hours(24*7))}});
    await audit(tx,null,user.id,"SESSION_CREATED",{surface:client,method});
    return {user,session};
  });
  res.json(await issue(res,session,user,refresh));
}
async function linkVerifiedIdentity(tx:Tx,email:string,subject:string,name:string|null){
  const user=await tx.user.upsert({where:{email},create:{email,neonSubject:subject,name},update:{}});
  if(user.neonSubject===subject) return user;
  const linked=await tx.user.updateMany({where:{id:user.id,neonSubject:null},data:{neonSubject:subject}});
  check(linked.count===1,409,"IDENTITY_CONFLICT","Use your existing email-code sign-in.");
  return user;
}
authRoutes.post("/auth/verify-otp",rateLimit("email-code-verify",90),async(req,res)=>{
  const {email,otp,challengeId,client}=z.object({email:emailSchema,challengeId:uuid,otp:z.string().regex(/^\d{6}$/),client:z.enum(["mobile","web"]).default("web")}).parse(req.body);
  const managedKey="byoo:managed:"+hmac(email);
  if(await redis.get(managedKey)===challengeId){
    await enforceRateLimit(res,"managed-verify",email,5,900);
    const result=await managedOtp("verify-email",{email,otp});
    const identity=z.object({id:z.string().min(1),email:emailSchema,emailVerified:z.literal(true),name:z.string().nullable().optional()}).safeParse(result?.user);
    check(identity.success && identity.data.email===email,401,"INVALID_OTP","Verify your email and sign in again.");
    const used=await redis.eval("if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",1,managedKey,challengeId);
    check(used===1,401,"INVALID_OTP","Request a new verification code.");
    await completeLogin(res,client,async tx=>{
      const user=await linkVerifiedIdentity(tx,email,identity.data.id,identity.data.name?.slice(0,80)??null);
      check(user.role==="CONSUMER",403,"STAFF_SIGN_IN","Use your operations sign-in.");
      return user;
    },"MANAGED_EMAIL_VERIFICATION");
    return;
  }
  otpProvider();
  const p=hmac(email);
  const keys=["byoo:lock:"+p,"byoo:challenge:"+challengeId,"byoo:active:"+p,"byoo:tries:"+p,"byoo:link:"+challengeId];
  const result=await redis.eval(verifyOtp,5,...keys,challengeId,hmac(challengeId+email+otp));
  check(result!=="LOCKED",429,"OTP_LOCKED","Too many attempts. Try again in 15 minutes.");
  check(typeof result==="string" && result.startsWith("OK:"),401,"INVALID_OTP","The code is incorrect or has expired.");
  const subject=result.slice(3);
  await completeLogin(res,client,tx=>subject?linkVerifiedIdentity(tx,email,subject,null):
    tx.user.upsert({where:{email},create:{email},update:{}}),subject?"PASSWORD_AND_EMAIL_CODE":"EMAIL_CODE");
});
for(const action of ["signup","signin"] as const){
  authRoutes.post("/auth/password/"+action,rateLimit("password:"+action,40),async(req,res)=>{
    const body=action==="signup"?signupBody.parse(req.body):passwordBody.parse(req.body);
    const email=body.email;
    await enforceRateLimit(res,"password-account",email,10,600);
    const identity=await passwordIdentity(body,action==="signup");
    if(!identity){
      res.json({verificationRequired:true,...await managedChallenge(email,action==="signin",res)});return;
    }
    const linked=await db.user.findUnique({where:{neonSubject:identity.subject}});
    if(linked) check(linked.email===email,409,"IDENTITY_CONFLICT","Use your existing email-code sign-in.");
    if(action==="signup" || !identity.verified && (!linked || linked.role!=="CONSUMER")){
      res.json({verificationRequired:true,...await requestCode(email,identity.subject)});return;
    }
    await completeLogin(res,body.client,tx=>linkVerifiedIdentity(tx,email,identity.subject,identity.name),"MANAGED_PASSWORD");
  });
}

authRoutes.post("/auth/password/recovery",rateLimit("recovery",20),async(req,res)=>{
  const {email,otp,password}=z.union([
    z.strictObject({email:emailSchema,otp:z.undefined().optional(),password:z.undefined().optional()}),
    z.strictObject({email:emailSchema,otp:z.string().regex(/^\d{6}$/),password:z.string().min(8).max(128)})
  ]).parse(req.body);
  await enforceRateLimit(res,otp?"reset":"reset-code",email,otp?5:1,otp?900:60);
  if(otp && password)await managedOtp("reset-password",{email,otp,password});
  else await managedOtp("request-password-reset",{email});
  if(otp)await db.session.deleteMany({where:{user:{email}}});
  res.json({success:true});
});

export function googleConfigured() {
  const base = process.env.NEON_AUTH_BASE_URL;
  const origin = process.env.NEON_AUTH_TRUSTED_ORIGIN;
  if (process.env.NEON_AUTH_GOOGLE_ENABLED !== "true" || !base || !URL.canParse(base) ||
      !origin || !allowedOrigins().includes(origin)) return false;
  const provider = new URL(base);
  return provider.protocol === "https:" && !provider.username && !provider.password;
}

// Only versions supporting both the browser and verifier-bound mobile exchange expose this route.
authRoutes.get("/auth/google/status", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ enabled: googleConfigured() && req.header("Origin") === process.env.NEON_AUTH_TRUSTED_ORIGIN });
});

authRoutes.post("/auth/google/session",rateLimit("google-session",40),async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  check(googleConfigured(),
    503,"GOOGLE_SIGN_IN_UNAVAILABLE","Google sign-in is temporarily unavailable.");
  check(req.header("Origin") === process.env.NEON_AUTH_TRUSTED_ORIGIN,
    403,"CSRF_REQUIRED","Return to the Byoo sign-in page and continue from there.");
  const {challenge}=z.strictObject({challenge:z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional()}).parse(req.body);
  const identity = await verifiedGoogleIdentity(cookies(req)[NEON_AUTH_SESSION_COOKIE_NAME]);
  const exchangeKey = `byoo:oauth-exchange:${hmac(identity.sessionId)}`;
  check(await redis.set(exchangeKey,"1","EX",8*24*60*60,"NX") === "OK",
    401,"INVALID_GOOGLE_SESSION","Start Google sign-in again to continue.");
  try {
    for(const name of [NEON_AUTH_SESSION_COOKIE_NAME,NEON_AUTH_SESSION_DATA_COOKIE_NAME])
      res.clearCookie(name,{...cookieOptions(),sameSite:"lax",secure:true});
    if(challenge){
      const code=randomBytes(32).toString("base64url");
      const {email,subject,name}=identity;
      await redis.set("byoo:mobile:"+digest(code)+":"+challenge,JSON.stringify({email,subject,name}),"EX",60);
      res.json({code});
      return;
    }
    await completeLogin(res,"web",async tx=>{
      const linked = await tx.user.findUnique({where:{neonSubject:identity.subject}});
      check(!linked || linked.email === identity.email,409,"IDENTITY_CONFLICT","Use your existing email-code sign-in.");
      const user = await linkVerifiedIdentity(tx,identity.email,identity.subject,identity.name);
      check(user.role === "CONSUMER",403,"GOOGLE_SIGN_IN_CONSUMERS_ONLY","Use an email code to access your operations account.");
      return user;
    },"MANAGED_GOOGLE");
  } finally {
    await identity.revoke();
  }
});

authRoutes.post("/auth/google/mobile",rateLimit("google-mobile",30),async(req,res)=>{
  const {code,verifier}=z.strictObject({code:z.string().regex(/^[A-Za-z0-9_-]{43}$/),verifier:z.string().regex(/^[a-f0-9]{64}$/)}).parse(req.body);
  const challenge=createHash("sha256").update(verifier).digest("base64url");
  const raw=await redis.getdel("byoo:mobile:"+digest(code)+":"+challenge);
  check(raw,401,"INVALID_GOOGLE_CODE","Sign in again to continue.");
  const identity=z.object({email:emailSchema,subject:z.string(),name:z.string().nullable()}).parse(JSON.parse(raw));
  await completeLogin(res,"mobile",async tx=>{
    const user=await linkVerifiedIdentity(tx,identity.email,identity.subject,identity.name);
    check(user.role==="CONSUMER",403,"GOOGLE_SIGN_IN_CONSUMERS_ONLY","Use your staff sign-in.");
    return user;
  },"MANAGED_GOOGLE");
});

authRoutes.post("/auth/refresh",rateLimit("token-refresh",120),async(req,res)=>{
  const raw=req.body?.refreshToken??cookies(req).byoo_refresh;
  check(typeof raw==="string" && raw.length<=256,401,"INVALID_SESSION","Sign in again.");
  const session=await db.session.findUnique({where:{refreshHash:digest(raw)},include:{user:true}});
  check(session && session.expiresAt>new Date(),401,"INVALID_SESSION","Sign in again.");
  if(session.surface==="web") check(!req.body?.refreshToken && validBrowserWrite(req,session.csrf),403,"CSRF_REQUIRED","Refresh your session before submitting this action.");
  const next=randomBytes(48).toString("base64url");
  const rotated=await db.session.updateMany({where:{id:session.id,refreshHash:session.refreshHash},data:{refreshHash:digest(next)}});
  check(rotated.count===1,401,"INVALID_SESSION","Sign in again.");
  res.json(await issue(res,session,session.user,next));
});
authRoutes.get("/auth/me",(req,res)=>res.json(publicUser(actor(req).user)));
authRoutes.post("/auth/logout",rateLimit("token-logout",120),async(req,res)=>{
  const a=actor(req);
  await db.session.deleteMany({where:{id:a.sessionId}});
  for(const n of ["byoo_session","byoo_refresh","byoo_csrf"]) res.clearCookie(n,cookieOptions());
  res.json({ok:true});
});
const profile=async(req:Request,res:Response)=>{
  const a=actor(req);
  const data=z.object({name:z.string().trim().min(2).max(80),sector:z.string().max(12),preferences:z.array(z.string().max(50)).max(20).optional()}).parse(req.body);
  check(await db.sector.findUnique({where:{id:data.sector}}),400,"INVALID_SECTOR","Select an Islamabad sector from the catalog.");
  check(a.user.role==="CONSUMER" || a.user.sector===data.sector,403,"FORBIDDEN","Admin sector assignments are managed separately.");
  res.json(publicUser(await db.user.update({where:{id:a.user.id},data})));
};
const limitProfileWrites = rateLimit("profile-write",60);
authRoutes.post("/auth/profile",limitProfileWrites,profile);
authRoutes.put("/users/profile",limitProfileWrites,profile);
