"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatPkr, type Dispute, type Notification, type Order, type Sector, type User } from "@byoo/contracts";
import { api, ApiError, errorText } from "../lib/api";
import Image from "next/image";
import { Matrix } from "./matrix";
import { SectorSelect } from "./discovery";
import { saveSector, useSector } from "../lib/preferences";
import { useSharedPosition } from "../app/providers";
import { GoogleSignIn } from "./google-sign-in";
import { safeNext } from "../lib/safe-next";

export function useUser() {
  return useQuery({queryKey:["user"], queryFn: async () => {
    try { return await api<User>("/auth/me"); }
    catch (error) {
      if (error instanceof ApiError && error.status===401) return null;
      throw error;
    }
  },retry:false});
}

export function RequireUser({ children, next }: { children: (user:User)=>React.ReactNode; next:string }) {
  const user=useUser();
  if(user.isPending) return <p role="status">Checking your session…</p>;
  if(user.isError) return <p className="error" role="alert">{errorText(user.error)}</p>;
  if(!user.data) return <div className="panel form-panel stack member-gate"><p className="eyebrow"><LockKeyhole size={14} aria-hidden="true" /> Household account</p><h2>Sign in to continue</h2><p>Use your email address to keep your pledges, receipts and pickup passes together.</p><Link className="button" href={`/sign-in?next=${encodeURIComponent(next)}`}>Sign in <ArrowRight size={16} aria-hidden="true" /></Link></div>;
  return children(user.data);
}

const emailSchema = z.object({email: z.string().trim().max(254).email("Enter a valid email address.").toLowerCase()});
const codeSchema = z.object({otp:z.string().regex(/^\d{6}$/,"Enter the six-digit code.")});
type Challenge = {challengeId:string; expiresIn:number; resendAfter:number};
type SignInMethod = "code" | "signin" | "signup";
export function SignIn({next="/discover"}: {next?:string}) {
  const router=useRouter();
  const client=useQueryClient();
  const emailForm=useForm<z.infer<typeof emailSchema>>({resolver:zodResolver(emailSchema),defaultValues:{email:""}});
  const codeForm=useForm<z.infer<typeof codeSchema>>({resolver:zodResolver(codeSchema),defaultValues:{otp:""}});
  const [sent,setSent]=useState<{email:string;challenge:Challenge;resendAt:number}>();
  const [now,setNow]=useState(0);
  const [method,setMethod]=useState<SignInMethod>("code");
  const [recovery,setRecovery]=useState(false);
  const [emailOpen,setEmailOpen]=useState(false);
  const [passwordBusy,setPasswordBusy]=useState(false);
  const [passwordError,setPasswordError]=useState("");
  const [notice,setNotice]=useState("");
  function enterAccount(user:User) {
    client.setQueryData(["user"],user);
    router.replace(user.name&&user.sector?safeNext(next):`/profile?next=${encodeURIComponent(safeNext(next))}`);
  }
  function changeMethod(value:SignInMethod) {
    setRecovery(false);setMethod(value);setPasswordError("");setNotice("");request.reset();verify.reset();
  }
  async function submitPassword(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(passwordBusy||method==="code")return;
    const form=event.currentTarget;
    const fields=new FormData(form);
    const email=String(fields.get("email")??"").trim().toLowerCase();
    emailForm.setValue("email",email);
    setPasswordError("");setNotice("");setPasswordBusy(true);
    try {
      if(recovery){
        await api("/auth/password/recovery",{method:"POST",body:{email,otp:fields.get("reset"),password:fields.get("password")}});
        form.reset();setRecovery(false);setNotice("Password updated. Sign in with your new password.");return;
      }
      const body={email,password:String(fields.get("password")??""),client:"web",
        ...(method==="signup" && {name:String(fields.get("name")??"").trim()})};
      const result=await api<{user:User}|({verificationRequired:true}&Partial<Challenge>)>(`/auth/password/${method}`,{method:"POST",body});
      form.reset();
      if("verificationRequired" in result) {
        if(result.challengeId && typeof result.resendAfter==="number" && typeof result.expiresIn==="number") {
          const timestamp=Date.now();
          setNow(timestamp);setMethod("code");codeForm.reset();
          setSent({email,challenge:{challengeId:result.challengeId,expiresIn:result.expiresIn,resendAfter:result.resendAfter},resendAt:timestamp+result.resendAfter*1000});
        } else {
          setMethod("signin");setNotice("Check your inbox to verify your email, then sign in with your password.");
        }
      } else enterAccount(await api<User>("/auth/me"));
    } catch(error) {setPasswordError(errorText(error));}
    finally {setPasswordBusy(false);}
  }
  useEffect(()=>{
    if(!sent)return;
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[sent]);
  const request=useMutation({mutationFn:async (input:z.infer<typeof emailSchema>&{previousChallengeId?:string})=>{
    const email=input.email;
    return {email,challenge:await api<Challenge>("/auth/request-otp",{method:"POST",body:{email,previousChallengeId:input.previousChallengeId}})};
  },onSuccess:value=>{
    const timestamp=Date.now();setNow(timestamp);setSent({...value,resendAt:timestamp+value.challenge.resendAfter*1000});codeForm.reset();
  }});
  const verify=useMutation({mutationFn:({otp}:z.infer<typeof codeSchema>)=>api<{user:User}>("/auth/verify-otp",{method:"POST",body:{email:sent?.email,challengeId:sent?.challenge.challengeId,otp,client:"web"}}),
    onSuccess:({user})=>enterAccount(user)});
  const wait=sent?Math.max(0,Math.ceil((sent.resendAt-now)/1000)):0;
  return <div className="content-grid sign-in-grid"><section className="panel form-panel stack">
    <p className="eyebrow"><ShieldCheck size={14} aria-hidden="true" /> Byoo household account</p>
    <h1>{sent?"Check your email":emailOpen&&method==="signup"?"Create your account":"Sign in to Byoo"}</h1>
    {!emailOpen?<><GoogleSignIn next={next}/><button className="button" onClick={()=>{changeMethod("signin");setEmailOpen(true)}}>Continue with email</button></>:<>
    {!sent&&<div className="auth-tabs" role="group" aria-label="Sign-in method">
      <button type="button" aria-pressed={method==="code"} disabled={passwordBusy||request.isPending} onClick={()=>changeMethod("code")}>Email code</button>
      <button type="button" aria-pressed={method==="signin"} disabled={passwordBusy||request.isPending} onClick={()=>changeMethod("signin")}>Password</button>
      <button type="button" aria-pressed={method==="signup"} disabled={passwordBusy||request.isPending} onClick={()=>changeMethod("signup")}>Create account</button>
    </div>}
    {notice&&<p role="status" className="success">{notice}</p>}
    {sent ? <form className="form" onSubmit={codeForm.handleSubmit(value=>verify.mutate(value))}>
      <p>Enter the six-digit code sent to <strong>{sent.email}</strong>.</p>
      <label>Verification code<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" {...codeForm.register("otp")}/></label>
      {codeForm.formState.errors.otp && <p className="error" role="alert">{codeForm.formState.errors.otp.message}</p>}
      <button className="button" disabled={verify.isPending||request.isPending}>Verify code <ArrowRight size={16}/></button>
      <div className="actions"><button className="button secondary small" type="button" disabled={wait>0||request.isPending||verify.isPending} onClick={()=>request.mutate({email:sent.email,previousChallengeId:sent.challenge.challengeId})}>{wait ? `Resend in ${wait}s` : "Resend code"}</button>
      <button className="button secondary small" type="button" disabled={request.isPending||verify.isPending} onClick={()=>{setSent(undefined);verify.reset();request.reset();}}>Change email</button></div>
    </form> : method!=="code" ? <form className="form" key={method} onSubmit={submitPassword}>
      {method==="signup"&&<label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={80} placeholder="Your full name" required/></label>}
      <label>Email address<input name="email" type="email" autoComplete="username" defaultValue={emailForm.getValues("email")} autoCapitalize="none" spellCheck={false} maxLength={254} placeholder="you@example.com" required/></label>
      {recovery&&<label>Reset code<input name="reset" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required/></label>}
      <label>{recovery?"New password":"Password"}<input name="password" type="password" autoComplete={recovery||method==="signup"?"new-password":"current-password"} minLength={method==="signup"?8:1} maxLength={128} placeholder={method==="signup"?"At least 8 characters":"Enter your password"} required aria-describedby={method==="signup"?"byoo-password-hint":undefined}/></label>
      {method==="signup"&&<small id="byoo-password-hint">Use at least 8 characters.</small>}
      {passwordError&&<p className="error" role="alert">{passwordError}</p>}
      <button className="button" disabled={passwordBusy}>{recovery?"Save password":method==="signup"?"Create account":"Sign in with password"} <ArrowRight size={16} aria-hidden="true"/></button>
      {method==="signin"&&!recovery&&<button type="button" className="text-link" disabled={passwordBusy} onClick={async event=>{
        const form=event.currentTarget.form!;
        const email=String(new FormData(form).get("email")??"").trim();
        if(!email){setPasswordError("Enter your email first.");return;}
        setPasswordBusy(true);setPasswordError("");
        try{
          await api("/auth/password/recovery",{method:"POST",body:{email}});
          (form.elements.namedItem("password") as HTMLInputElement).value="";
          setRecovery(true);setNotice("Enter the code from your email and a new password.");
        }catch(e){setPasswordError(errorText(e));}finally{setPasswordBusy(false);}
      }}>Forgot password?</button>}
    </form> : <form className="form" onSubmit={emailForm.handleSubmit(value=>request.mutate(value))}>
      <p>We&apos;ll send a one-time six-digit sign-in code straight to your inbox.</p>
      <label>Email address<input type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} placeholder="you@example.com" required {...emailForm.register("email")}/></label>
      {emailForm.formState.errors.email && <p className="error" role="alert">{emailForm.formState.errors.email.message}</p>}
      <button className="button" disabled={request.isPending}>Send code <ArrowRight size={16}/></button>
    </form>}
    {(request.isError||verify.isError) && <p className="error" role="alert">{errorText(verify.error??request.error)}</p>}
    {!sent&&<button className="text-link" onClick={()=>{setRecovery(false);setEmailOpen(false)}}>Back to sign in</button>}</>}
  </section><aside className="panel stack sign-in-aside"><p className="eyebrow"><Sparkles size={14} aria-hidden="true" /> Islamabad pantry</p><h2>Find your next grocery pool.</h2><p>Explore live wholesale prices, neighbor pledges, and collection hubs before you commit. All checkout and fulfillment are simulated.</p><Link className="text-link" href="/discover">Browse nearby pools <ArrowRight size={16} aria-hidden="true" /></Link></aside></div>;
}

export function WebOnboarding() {
  const [step,setStep]=useState(0);
  const [resumed,setResumed]=useState(false);
  const sector=useSector();
  const {setPosition}=useSharedPosition();
  const pages = [
    {title:"Discover Byoo", description:"Nearby households in Islamabad combine demand for everyday essentials to unlock wholesale pricing without buying in bulk alone."},
    {title:"Reach the minimum together", description:"Your quantity joins the collective pledge. Try adding your share to this sample 40-unit rice pool."},
    {title:"Review your checkout", description:"Checkout opens at the wholesale minimum. Stripe accepts test cards only. Collect your order with your four-digit code after inspection."},
    {title:"Pick your neighborhood", description:"Choose your Islamabad sector to personalize nearby pools and collection hubs. You can browse before creating an account."},
  ];
  function event(eventName:string,at:number) {
    const identity=localStorage.getItem("byoo-web-onboarding-id")??crypto.randomUUID();
    localStorage.setItem("byoo-web-onboarding-id",identity);
    void api("/onboarding/events",{method:"POST",body:{event:eventName,step:String(at+1),sessionId:identity}}).catch(()=>{});
  }
  function resume() {
    const stored=Number(localStorage.getItem("byoo-web-onboarding-step")??0);
    setStep(Math.max(0,Math.min(3,Number.isFinite(stored)?stored:0)));
    setResumed(true);
    event("ONBOARDING_STARTED",stored);
    event("SCREEN_VIEWED",stored);
  }
  function change(next:number) {
    setStep(next);localStorage.setItem("byoo-web-onboarding-step",String(next));event("SCREEN_VIEWED",next);
  }
  const page=pages[step]??pages[0]!;
  return <div className="walkthrough">
    <aside className="walkthrough-media">
      <AnimatePresence mode="wait">
        <motion.div
          key={resumed ? `step-${step}` : "intro"}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          style={{ width: "100%", display: "grid", placeItems: "center" }}
        >
          {resumed && step===1 ? <div className="walkthrough-pledge"><Matrix quantity={32} target={40} interactive/></div>
            : <Image className="walkthrough-scene" alt="" width={760} height={760}
                sizes="(max-width:760px) 70vw, 420px"
                src={resumed ? ["/pool.webp","/retail.webp","/payment.webp","/location.webp"][step] ?? "/welcome.webp" : "/welcome.webp"}/>}
        </motion.div>
      </AnimatePresence>
    </aside>
    <section className="panel form-panel stack onboarding-panel">
      <p className="eyebrow"><CheckCircle2 size={14} aria-hidden="true" /> Getting started {resumed ? `· Step ${step + 1} of ${pages.length}` : ""}</p>
      <AnimatePresence mode="wait">
        <motion.div
          key={resumed ? `copy-${step}` : "copy-intro"}
          className="stack"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          <h1>{resumed?page.title:"Better buying starts together."}</h1>
          {!resumed?<><p>See how Islamabad neighborhoods combine pantry orders to unlock wholesale pricing in under a minute.</p><div className="actions"><button className="button" onClick={resume}>Discover Byoo <ArrowRight size={16} aria-hidden="true" /></button><Link className="button secondary" href="/sign-in">I already have an account</Link></div></>:<>
            <progress aria-label="Onboarding progress" value={step+1} max={4}/>
            <p>{page.description}</p>
            {step===3&&<SectorSelect value={sector} onChange={value=>{saveSector(value);setPosition(undefined);event("SECTOR_SELECTED",step);}}/>}
            <div className="actions">{step>0&&<button className="button secondary" onClick={()=>change(step-1)}>Back</button>}
            {step<3?<button className="button" onClick={()=>change(step+1)}>Continue <ArrowRight size={15} aria-hidden="true" /></button>:<Link className="button" href="/discover" onClick={()=>{saveSector(sector);localStorage.removeItem("byoo-web-onboarding-step");event("ONBOARDING_COMPLETED",step);}}>Explore nearby pools <ArrowRight size={15} aria-hidden="true" /></Link>}
            {step<3&&<Link className="text-link" href="/discover" onClick={()=>event("SCREEN_SKIPPED",step)}>Skip to discovery</Link>}</div>
          </>}
        </motion.div>
      </AnimatePresence>
  </section></div>;
}

export function Profile({ user, next }: {user:User; next?:string}) {
  const client=useQueryClient();
  const router=useRouter();
  const preferred=useSector();
  const {setPosition}=useSharedPosition();
  const [editedSector,setSector]=useState<Sector>();
  const sector=editedSector??user.sector??preferred;
  const [name,setName]=useState(user.name??"");
  const [preferences,setPreferences]=useState<string[]>(user.preferences??[]);
  const [notice,setNotice]=useState("");
  const save=useMutation({mutationFn:()=>api<User>("/auth/profile",{method:"POST",body:{name:name.trim(),sector,preferences}}),
    onSuccess:(updated)=>{if(updated.sector)saveSector(updated.sector);client.setQueryData(["user"],updated);setNotice("Profile saved.");if(next)router.replace(safeNext(next));}});
  const logout=useMutation({mutationFn:()=>api("/auth/logout",{method:"POST",body:{}}),onSuccess:()=>{setPosition(undefined);client.clear();client.setQueryData(["user"],null);router.replace("/");}});
  return <div className="content-grid"><section className="panel stack"><Image className="profile-scene" alt="" width={760} height={760} src="/profile.webp"/><h2>Your profile</h2><form className="form" onSubmit={e=>{e.preventDefault();save.mutate();}}>
    <label>Full name<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" minLength={2} maxLength={80} required/></label>
    <SectorSelect value={sector} onChange={setSector}/>
    <fieldset><legend>Shopping preferences</legend><div className="actions">{["Rice","Flour","Cooking essentials","Tea","Pulses"].map(value=><label key={value} className="chip"><input type="checkbox" checked={preferences.includes(value)} onChange={e=>setPreferences(items=>e.target.checked?[...items,value]:items.filter(item=>item!==value))}/> {value}</label>)}</div></fieldset>
    <button className="button" disabled={save.isPending}>Save profile</button></form>{notice&&<p role="status" className="success">{notice}</p>}{save.isError&&<p role="alert" className="error">{errorText(save.error)}</p>}</section>
    <section className="panel stack"><h3>Settings and privacy</h3><p>{user.email ?? user.phone ?? "Household account"}</p><Link className="text-link" href="/activity">Notifications and activity <ArrowRight size={16}/></Link><p>Byoo stores your selected sector and profile preferences for the academic demo.</p><details><summary>Help and about</summary><p>Use My pools to request help with a simulated order. Byoo does not move money or physically deliver goods.</p></details><button className="button secondary" onClick={()=>logout.mutate()} disabled={logout.isPending}>Log out</button>{logout.isError&&<p role="alert" className="error">{errorText(logout.error)}</p>}</section></div>;
}

export function Activity() {
  const client=useQueryClient();
  const events=useQuery({queryKey:["notifications"],queryFn:()=>api<Notification[]>("/notifications"),refetchInterval:30000});
  const read=useMutation({mutationFn:(id:string)=>api<Notification>(`/notifications/${id}/read`,{method:"POST",body:{}}),onSuccess:()=>{void client.invalidateQueries({queryKey:["notifications"]});}});
  return <div className="stack"><h2>Activity</h2>{events.isPending?<p role="status">Loading activity…</p>:events.isError?<p role="alert" className="error">{errorText(events.error)}</p>:!events.data.length?<p className="empty">Pool milestones will appear here.</p>:events.data.map(event=><article className="record" key={event.id}><div><h3>{event.title}</h3><p>{event.message}</p>{event.poolId&&<Link className="text-link" href={`/tracker/${event.poolId}`}>Open tracker <ArrowRight size={15}/></Link>}</div>{event.readAt?<span>Read</span>:<button className="button secondary small" type="button" onClick={()=>read.mutate(event.id)}>Mark read</button>}</article>)}{read.isError&&<p role="alert" className="error">{errorText(read.error)}</p>}</div>;
}

export function Transactions() {
  const orders=useQuery({queryKey:["transactions"],queryFn:()=>api<Order[]>("/escrow/transactions")});
  return <div className="stack"><h2>Payment history</h2>{orders.isPending?<p role="status">Loading transactions…</p>:orders.isError?<p className="error" role="alert">{errorText(orders.error)}</p>:!orders.data.length?<p className="empty">Your checkout history will appear here.</p>:orders.data.map(order=><article className="panel stack" key={order.id}><h3>{order.pool.product.name}</h3><p>{formatPkr(order.totalPayable)} · {order.payment?"Stripe test · "+order.payment.state.replaceAll("_"," "):order.method?"Historical demo":"Awaiting checkout"} · {new Date(order.payment?.paidAt??order.updatedAt).toLocaleDateString("en-PK",{timeZone:"Asia/Karachi"})}</p><p>Reference {order.paymentReference??"Pending"} · Order {order.id.slice(0,8)}</p>{order.payment?.receipt&&<a href={order.payment.receipt}>Stripe test receipt</a>}<details><summary>Receipt</summary><p>{order.quantity} units · Wholesale {formatPkr(order.wholesaleSubtotal)} · Fee {formatPkr(order.platformFee)} · Refunded {formatPkr(order.refundedAmount)}</p><Link href={`/tracker/${order.pool.id}`}>Open pool tracker</Link></details></article>)}</div>;
}

export function Disputes() {
  const disputes=useQuery({queryKey:["disputes"],queryFn:()=>api<Dispute[]>("/disputes")});
  return <div className="stack"><h2>Disputes</h2>{disputes.isPending?<p role="status">Loading disputes…</p>:disputes.isError?<p className="error" role="alert">{errorText(disputes.error)}</p>:!disputes.data.length?<p className="empty">No disputes. To report an issue, open the order from My pools.</p>:disputes.data.map(dispute=><article className="record" key={dispute.id}><div><h3>{dispute.category.replaceAll("_"," ")}</h3><p>{dispute.description}</p>{dispute.notes&&<p>{dispute.notes}</p>}</div><span className="chip">{dispute.status.replaceAll("_"," ")}</span></article>)}</div>;
}
