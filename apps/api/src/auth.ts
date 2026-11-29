import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { db, redis, secret, hours } from "./db.js";
import { check, actor, audit, digest } from "./http.js";
import type { Session, User } from "./generated/prisma/client.js";

export const publicUser=(u:User)=>({id:u.id,phone:u.phone,name:u.name,sector:u.sector,role:u.role,preferences:u.preferences,profileComplete:!!(u.name&&u.sector)});
const key=()=>new TextEncoder().encode(secret());
export const hmac=(v:string)=>createHmac("sha256",secret()).update(v).digest("hex");
const uuid=z.string().uuid();
const phoneSchema=z.string().transform(s=>s.replace(/[\s()-]/g,"").replace(/^03/,"+923").replace(/^923/,"+923").replace(/^3(?=\d{9}$)/,"+923")).pipe(z.string().regex(/^\+923\d{9}$/));
const cookieOptions=()=>({httpOnly:true,secure:process.env.NODE_ENV==="production" || process.env.COOKIE_SECURE==="true",sameSite:"strict" as const,path:"/"});
export const cookies=(req:Request)=>Object.fromEntries((req.headers.cookie??"").split(";").map(s=>s.trim().split("=")).filter(a=>a.length===2));
export const allowedOrigins=()=> (process.env.TRUSTED_ORIGINS??"http://localhost:3000,http://localhost:3001").split(",").map(s=>s.trim()).filter(Boolean);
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
if previous then redis.call('DEL','byoo:challenge:'..previous) end
redis.call('SET',KEYS[3],ARGV[1],'EX',120)
redis.call('SET',KEYS[4],ARGV[2],'EX',120)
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
redis.call('DEL',KEYS[2],KEYS[3],KEYS[4]); return 'OK'`;

const reserveTwilioCheck=`
if redis.call('EXISTS',KEYS[1])==1 then return 'LOCKED' end
if redis.call('GET',KEYS[3])~=ARGV[1] or redis.call('GET',KEYS[2])~='twilio' then return 'INVALID' end
local attempts=redis.call('INCR',KEYS[4])
if attempts==1 then redis.call('EXPIRE',KEYS[4],900) end
if attempts>3 then redis.call('SET',KEYS[1],'1','EX',900); return 'LOCKED' end
return attempts`;
const finishTwilioCheck=`
if redis.call('GET',KEYS[3])~=ARGV[1] or redis.call('GET',KEYS[2])~='twilio' then return 'INVALID' end
if ARGV[2]=='approved' and redis.call('EXISTS',KEYS[1])==0 then
  redis.call('DEL',KEYS[2],KEYS[3],KEYS[4]); return 'OK'
end
if tonumber(ARGV[3])>=3 then
  redis.call('SET',KEYS[1],'1','EX',900); redis.call('DEL',KEYS[2],KEYS[3],KEYS[4]); return 'LOCKED'
end
return 'INVALID'`;

function otpProvider() {
  const name = process.env.OTP_PROVIDER ?? process.env.OTP_MODE;
  if (name === "twilio") return name;
  check((name === "demo" || name === "mock") && process.env.NODE_ENV !== "production",
    503, "OTP_UNAVAILABLE", "Phone verification is unavailable.");
  return "demo";
}

async function twilio(resource: "Verifications" | "VerificationCheck", fields: Record<string, string>) {
  const sid = process.env.TWILIO_VERIFY_SERVICE_SID;
  const username = process.env.TWILIO_API_KEY_SID ?? process.env.TWILIO_ACCOUNT_SID;
  const password = process.env.TWILIO_API_KEY_SECRET ?? process.env.TWILIO_AUTH_TOKEN;
  check(sid && /^VA[0-9a-f]{32}$/i.test(sid) && username && password,
    503, "OTP_UNAVAILABLE", "Phone verification is unavailable.");
  const response = await fetch(`https://verify.twilio.com/v2/Services/${sid}/${resource}`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${username}:${password}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (resource === "VerificationCheck" && response?.status === 404) return "pending";
  check(response?.ok,503,"OTP_UNAVAILABLE","Phone verification is temporarily unavailable.");
  const payload = await response.json().catch(() => null);
  return payload?.status as string | undefined;
}

export const authRoutes=Router();
authRoutes.post("/auth/request-otp",async(req,res)=>{
  const {phone}=z.object({phone:phoneSchema}).parse(req.body);
  const challengeId=randomUUID();
  const provider=otpProvider();
  const fixed=process.env.OTP_DEMO_CODE ?? process.env.DEMO_OTP ?? "123456";
  check(provider === "twilio" || /^\d{6}$/.test(fixed),503,"OTP_UNAVAILABLE","Phone verification is unavailable.");
  const p=hmac(phone);
  const stored = provider === "twilio" ? "twilio" : hmac(challengeId+phone+fixed);
  const result=await redis.eval(issueOtp,4,"byoo:lock:"+p,"byoo:resend:"+p,"byoo:active:"+p,"byoo:challenge:"+challengeId,challengeId,stored);
  check(result==="OK",429,String(result)==="RESEND"?"OTP_RESEND_LIMIT":"OTP_LOCKED","Please wait before requesting another code.");
  if (provider === "twilio") await twilio("Verifications", { To: phone, Channel: "sms" });
  res.json({challengeId,expiresIn:120,resendAfter:30});
});
authRoutes.post("/auth/verify-otp",async(req,res)=>{
  const {phone,otp,challengeId,client}=z.object({phone:phoneSchema,challengeId:uuid,otp:z.string().regex(/^\d{6}$/),client:z.enum(["mobile","web"]).default("web")}).parse(req.body);
  const p=hmac(phone);
  const keys = ["byoo:lock:"+p,"byoo:challenge:"+challengeId,"byoo:active:"+p,"byoo:tries:"+p];
  let result: unknown;
  if (otpProvider() === "twilio") {
    const attempt = await redis.eval(reserveTwilioCheck,4,...keys,challengeId);
    if (typeof attempt === "number") {
      const status = await twilio("VerificationCheck", { To: phone, Code: otp });
      result = await redis.eval(finishTwilioCheck,4,...keys,challengeId,status ?? "pending",attempt);
    } else result = attempt;
  } else {
    result = await redis.eval(verifyOtp,4,...keys,challengeId,hmac(challengeId+phone+otp));
  }
  check(result!=="LOCKED",429,"OTP_LOCKED","Too many attempts. Try again in 15 minutes.");
  check(result==="OK",401,"INVALID_OTP","The code is incorrect or has expired.");
  const user=await db.user.upsert({where:{phone},create:{phone},update:{}});
  const refresh=randomBytes(48).toString("base64url");
  const session=await db.session.create({data:{userId:user.id,surface:client,csrf:randomBytes(24).toString("hex"),refreshHash:digest(refresh),expiresAt:new Date(Date.now()+hours(24*7))}});
  await audit(db,null,user.id,"SESSION_CREATED",{surface:client});
  res.json(await issue(res,session,user,refresh));
});
authRoutes.post("/auth/refresh",async(req,res)=>{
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
authRoutes.post("/auth/logout",async(req,res)=>{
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
authRoutes.post("/auth/profile",profile);
authRoutes.put("/users/profile",profile);
