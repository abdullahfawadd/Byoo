import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { db, redis, secret, hours } from "./db.js";
import { check, actor, audit, digest } from "./http.js";
import type { Session, User } from "./generated/prisma/client.js";

import { emailSchema, issueCode, otpProvider, sendEmailCode } from "./email-otp.js";
import { otpLifetimeSeconds } from "./sign-in-email.js";

export const publicUser=(u:User)=>({id:u.id,phone:u.phone,email:u.email,name:u.name,sector:u.sector,role:u.role,preferences:u.preferences,profileComplete:!!(u.name&&u.sector)});
const key=()=>new TextEncoder().encode(secret());
export const hmac=(v:string)=>createHmac("sha256",secret()).update(v).digest("hex");
const uuid=z.string().uuid();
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
redis.call('SET',KEYS[3],ARGV[1],'EX',ARGV[3])
redis.call('SET',KEYS[4],ARGV[2],'EX',ARGV[3])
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

export const authRoutes=Router();
authRoutes.post("/auth/request-otp",async(req,res)=>{
  const {email}=z.object({email:emailSchema}).parse(req.body);
  const challengeId=randomUUID();
  const provider=otpProvider();
  const code=issueCode(provider);
  const p=hmac(email);
  const challengeKey="byoo:challenge:"+challengeId;
  const activeKey="byoo:active:"+p;
  const cooldownKey="byoo:resend:"+p;
  const result=await redis.eval(issueOtp,4,"byoo:lock:"+p,cooldownKey,activeKey,challengeKey,challengeId,hmac(challengeId+email+code),otpLifetimeSeconds);
  check(result==="OK",429,result==="RESEND"?"OTP_RESEND_LIMIT":"OTP_LOCKED","Please wait before requesting another code.");
  if (provider === "resend") {
    try { await sendEmailCode(email,code,challengeId); }
    catch (error) {
      await redis.eval("if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1],KEYS[2]) end return 0",
        2,activeKey,challengeKey,challengeId);
      throw error;
    }
  }
  res.json({challengeId,expiresIn:otpLifetimeSeconds,resendAfter:30});
});
authRoutes.post("/auth/verify-otp",async(req,res)=>{
  const {email,otp,challengeId,client}=z.object({email:emailSchema,challengeId:uuid,otp:z.string().regex(/^\d{6}$/),client:z.enum(["mobile","web"]).default("web")}).parse(req.body);
  otpProvider();
  const p=hmac(email);
  const keys=["byoo:lock:"+p,"byoo:challenge:"+challengeId,"byoo:active:"+p,"byoo:tries:"+p];
  const result=await redis.eval(verifyOtp,4,...keys,challengeId,hmac(challengeId+email+otp));
  check(result!=="LOCKED",429,"OTP_LOCKED","Too many attempts. Try again in 15 minutes.");
  check(result==="OK",401,"INVALID_OTP","The code is incorrect or has expired.");
  const user=await db.user.upsert({where:{email},create:{email},update:{}});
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
