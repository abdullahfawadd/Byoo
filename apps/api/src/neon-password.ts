import { randomBytes } from "node:crypto";
import { createAuthServer, NEON_AUTH_SESSION_COOKIE_NAME, type RequestContext } from "@neon/auth/server";
import { z } from "zod";
import { check, Fault } from "./http.js";
import { emailSchema } from "./email-otp.js";

export const passwordBody=z.object({
  email:emailSchema,password:z.string().min(8).max(128),client:z.enum(["web","mobile"]).default("web"),
});
export const signupBody=passwordBody.extend({name:z.string().trim().min(2).max(80)});

/** The provider cookie jar exists only for this one exchange. No caller cookie reaches Neon. */
export function managedClient(initialCookie="") {
  const baseUrl=process.env.NEON_AUTH_BASE_URL;
  const origin=process.env.NEON_AUTH_TRUSTED_ORIGIN;
  check(baseUrl && origin,503,"PASSWORD_UNAVAILABLE","Password access is temporarily unavailable.");
  const provider=new URL(baseUrl);
  check(provider.protocol==="https:" && !provider.username && !provider.password,503,"PASSWORD_UNAVAILABLE","Password access is temporarily unavailable.");
  let cookie=initialCookie;
  const context:RequestContext={
    getCookies:()=>cookie,getHeader:()=>null,getOrigin:()=>origin,getFramework:()=>"express",
    setCookie(name,value,options) {
      if(name===NEON_AUTH_SESSION_COOKIE_NAME) cookie=options.maxAge===0 || !value ? "" : name+"="+value;
    },
  };
  return createAuthServer({baseUrl,context:()=>context,cookieSecret:randomBytes(32).toString("hex")});
}

export function providerError(error:{code?:string;status:number},signup:boolean):never {
  if(error.status===429) throw new Fault(429,"PASSWORD_RATE_LIMIT","Too many attempts. Try again later.");
  if(error.status>=500 || error.code==="INVALID_ORIGIN") throw new Fault(503,"PASSWORD_UNAVAILABLE","Password access is temporarily unavailable.");
  if(signup) throw new Fault(400,"SIGNUP_UNAVAILABLE","Unable to create this account. Try signing in or use an email code.");
  throw new Fault(401,"INVALID_PASSWORD","Check your email address and password.");
}

export async function passwordIdentity(data:z.infer<typeof passwordBody> & {name?:string}, signup:boolean) {
  const auth=managedClient();
  const result=signup
    ? await auth.signUp.email({email:data.email,password:data.password,name:data.name!})
    : await auth.signIn.email({email:data.email,password:data.password});
  if(result.error?.code==="EMAIL_NOT_VERIFIED") return null;
  if(result.error) providerError(result.error,signup);
  // Signup may deliberately omit a session until the managed provider verifies the mailbox.
  if(signup && !result.data?.token) return null;
  try {
    const session=await auth.getSession();
    if(session.error) providerError(session.error,false);
    const u=session.data?.user;
    check(u && typeof u.id==="string" && u.id.length>0 && u.email.toLowerCase()===data.email,
      401,"INVALID_SESSION","Sign in again to continue.");
    return {subject:u.id,verified:u.emailVerified===true,name:u.name?.slice(0,80) || null};
  } finally {
    // Authentication transfers to Byoo's own revocable session; discard the one-time upstream session.
    await auth.signOut().catch(()=>undefined);
  }
}

// Only server-selected Managed Better Auth paths may receive these credentials.
export async function managedOtp(path:"verify-email"|"send-verification-otp"|"request-password-reset"|"reset-password",body:Record<string,string>){
  const base=process.env.NEON_AUTH_BASE_URL,origin=process.env.NEON_AUTH_TRUSTED_ORIGIN;
  check(base && origin && new URL(base).protocol==="https:",503,"OTP_UNAVAILABLE","Email verification is unavailable.");
  const result=await fetch(base.replace(/\/+$/,"")+"/email-otp/"+path,{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
    headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(body)
  });
  check(result.ok,400,"OTP_FAILED","Could not complete verification. Check your details and try again.");
  return result.json();
}
