"use client";

import { Activity, ArrowRight, BarChart3, Boxes, ChevronRight, ClipboardCheck, FileCheck2, FlaskConical, HandCoins, History, LayoutDashboard, LockKeyhole, LogOut, MapPin, Menu, Moon, PackageCheck, Sun, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { partnerMarkPaths } from "@byoo/design";
import { sectors } from "@byoo/contracts";
import type { User } from "@byoo/contracts";
import { useEffect, useRef, useSyncExternalStore, useState } from "react";
import Link from "next/link";
import { api, ApiError, errorText } from "../lib/api";
import { sectorName } from "../lib/operations";
import { AnalyticsView, AuditView, DashboardView, DisputesView, LedgerView, MLView, SuppliersView } from "./platform";
import { FulfillmentView, LbiQueue } from "./lbi";
import { StatusMessage } from "./ui";

const platform = [
  { id:"overview", label:"Overview", icon:LayoutDashboard, page:DashboardView },
  { id:"analytics", label:"Sector analytics", icon:BarChart3, page:AnalyticsView },
  { id:"suppliers", label:"Supplier catalog", icon:Boxes, page:SuppliersView },
  { id:"ledger", label:"Simulated ledger", icon:HandCoins, page:LedgerView },
  { id:"disputes", label:"Dispute queue", icon:FileCheck2, page:DisputesView },
  { id:"models", label:"ML monitoring", icon:Activity, page:MLView },
  { id:"audit", label:"Audit log", icon:History, page:AuditView },
] as const;
const lbi = [
  { id:"review", label:"Approval queue", icon:ClipboardCheck, page:LbiQueue },
  { id:"fulfillment", label:"Fulfillment", icon:PackageCheck, page:FulfillmentView },
] as const;
function subscribeLocation(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}
const currentLocation = () => window.location.hash.replace(/^#\/?/, "");
function subscribe(callback: () => void) {
  const preference = matchMedia("(prefers-color-scheme: dark)");
  preference.addEventListener("change", callback);
  window.addEventListener("byoo-theme", callback);
  return () => {
    preference.removeEventListener("change", callback);
    window.removeEventListener("byoo-theme", callback);
  };
}
const theme=()=>document.documentElement.dataset.theme??(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");

function Brand() {
  return <div className="admin-brand"><svg width="40" height="40" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#5144e8"/><path d={partnerMarkPaths[0]} fill="#fff"/><path d={partnerMarkPaths[1]} fill="#d9f36a"/></svg><div><strong>byoo<span>.</span></strong><small>Operations</small></div></div>;
}

function PilotMap() {
  return <svg className="pilot-map" aria-hidden="true" viewBox="0 0 500 240">
    <defs><pattern id="districts" height="36" width="44" patternUnits="userSpaceOnUse">
      <path d="M0 36V0h44" fill="none" stroke="currentColor" strokeOpacity=".16"/></pattern></defs>
    <rect height="240" width="500" fill="url(#districts)"/>
    {sectors.map(s => {
      const x = 38 + (s.lng - 72.9757) * 3820;
      const y = 25 + (33.722 - s.lat) * 3370;
      return <g key={s.id} transform={"translate(" + x + " " + y + ")"}><circle r="9" fill="none" stroke="currentColor" opacity=".42"/>
        <circle r="3" fill="currentColor"/><text x="9" y="-6">{s.label}</text></g>;
    })}
  </svg>;
}

function ThemeSwitch() {
  const currentTheme = useSyncExternalStore(subscribe, theme, () => "light");
  const dark = currentTheme === "dark";
  function toggle() {
    const nextTheme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    try { localStorage.setItem("byoo-operations-theme", nextTheme); } catch {}
    window.dispatchEvent(new Event("byoo-theme"));
  }
  return <button className="icon" onClick={toggle} aria-label={dark ? "Use light theme" : "Use dark theme"}>
    {dark ? <Sun size={18}/> : <Moon size={18}/>}
  </button>;
}

function Login() {
  const client=useQueryClient();
  const [email,setEmail]=useState("");
  const [otp,setOtp]=useState("");
  const address = email.trim().toLowerCase();
  const challenge=useMutation({mutationFn:()=>api<{challengeId:string}>("/auth/request-otp",{method:"POST",body:{email:address}})});
  const signIn=useMutation({mutationFn:()=>api<{user:User}>("/auth/verify-otp",{method:"POST",body:{email:address,otp,challengeId:challenge.data?.challengeId,client:"web"}}),
  onSuccess:({user})=>client.setQueryData(["operations-user"],user)});
  return <main id="content" className="login-screen">
    <div className="login-poster"><Brand/>
      <div className="poster-copy"><h1>Marketplace<br/>operations.</h1><p>Sector approvals, purchase orders and consumer casework for the Islamabad pilot.</p></div>
      <figure className="coverage"><PilotMap/><figcaption><span><MapPin size={15} aria-hidden="true"/>Islamabad pilot</span><span>{sectors.length} sectors</span></figcaption></figure>
    </div>
    <div className="login-content">
      <div className="login-theme"><ThemeSwitch/></div>
      <section className="login-card" aria-labelledby="sign-in-heading">
        <span className="login-icon"><LockKeyhole size={23} aria-hidden="true"/></span>
        <h2 id="sign-in-heading">Sign in to Byoo Operations</h2>
        <p>{challenge.isSuccess ? <>Enter the six-digit code sent to <strong>{address}</strong>.</> : "Use the email address assigned to your platform or LBI account."}</p>
        <form onSubmit={event=>{event.preventDefault();if(challenge.isSuccess)signIn.mutate();else challenge.mutate();}}>
          {!challenge.isSuccess?<label>Email address<input value={email} onChange={event=>setEmail(event.target.value)} autoComplete="email" type="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" required disabled={challenge.isPending}/></label>:
          <label>Verification code<input value={otp} onChange={event=>setOtp(event.target.value.replace(/\D/g,""))} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required/></label>}
          <button className="action" disabled={challenge.isPending||signIn.isPending}>{challenge.isSuccess?"Verify code":"Send code"}<ArrowRight size={16} aria-hidden="true"/></button>
          {challenge.isSuccess&&<button className="action secondary" type="button" disabled={signIn.isPending} onClick={()=>{challenge.reset();signIn.reset();setOtp("");}}>Change email</button>}
          <StatusMessage error={signIn.error ?? challenge.error}/>
        </form>
        <Link className="tour-link" href="/tour">Preview the operations workspace <ArrowRight size={15} aria-hidden="true"/></Link>
      </section>
      <p className="login-environment"><FlaskConical size={15} aria-hidden="true"/> Academic simulation</p>
    </div>
  </main>;
}

export function Console() {
  const client=useQueryClient();
  const location = useSyncExternalStore(subscribeLocation, currentLocation, () => "");
  const [selected, record] = location.split("/");
  const [menu,setMenu]=useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    const ended = () => {
      client.removeQueries({ queryKey: ["operations"] });
      client.setQueryData(["operations-user"], null);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setMenu(false);
    };
    window.addEventListener("byoo-session-ended", ended);
    return () => window.removeEventListener("byoo-session-ended", ended);
  }, [client]);
  useEffect(() => {
    if (!menu) return;
    const mobile = matchMedia("(max-width: 768px)");
    const resize = () => { if (!mobile.matches) setMenu(false); };
    mobile.addEventListener("change", resize);
    navigation.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.focus();
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") closeMenu();
    }
    window.addEventListener("keydown", dismiss);
    return () => { window.removeEventListener("keydown", dismiss); mobile.removeEventListener("change", resize); };
  }, [menu]);
  const session=useQuery({queryKey:["operations-user"],queryFn:async()=>{
    try{return await api<User>("/auth/me");}catch(error){
      if(error instanceof ApiError && error.status===401)return null;
      throw error;
    }
  },retry:false});
  const logout=useMutation({mutationFn:()=>api("/auth/logout",{method:"POST",body:{}}),onSuccess:()=>{client.clear();client.setQueryData(["operations-user"],null);window.history.replaceState(null, "", window.location.pathname + window.location.search);setMenu(false);}});
  function closeMenu() {
    setMenu(false);
    menuToggle.current?.focus();
  }
  function navigate(id: string) {
    window.location.hash = "/" + id;
    setMenu(false);
    requestAnimationFrame(() => content.current?.focus());
    window.scrollTo({ top: 0 });
  }
  if(session.isPending) return <main id="content" className="surface status-page"><Brand/><p role="status">Checking your session…</p></main>;
  if(session.isError) return <main id="content" className="surface status-page"><Brand/><p role="alert" className="danger">{errorText(session.error)}</p><button className="action" onClick={()=>{void session.refetch();}}>Retry</button></main>;
  if(!session.data)return <Login/>;
  if(session.data.role==="CONSUMER")return <main id="content" className="surface status-page"><Brand/><h1>Operations access required</h1><p>Sign in with your assigned platform or simulated LBI account.</p><button className="action" onClick={()=>logout.mutate()}>Sign out</button></main>;
  const lbiRole=session.data.role==="LBI_ADMIN";
  const nav=lbiRole?lbi:platform;
  const active=nav.find(item=>item.id===selected)??nav[0]!;
  let view;
  if (active.id === "overview") view = <DashboardView navigate={navigate}/>;
  else if (active.id === "disputes") view = <DisputesView key={record} selectedCase={record}/>;
  else if (active.id === "review") view = <LbiQueue openFulfillment={() => navigate("fulfillment")}/>;
  else {
    const Page = active.page;
    view = <Page key={active.id}/>;
  }
  return <div className="ops-shell">
    {menu && <button className="menu-scrim" type="button" onClick={closeMenu} tabIndex={-1} aria-label="Close navigation"/>}
    <aside id="operations-navigation" className={`sidebar ${menu ? "open" : ""}`} role={menu ? "dialog" : undefined}
      aria-modal={menu || undefined} aria-label={menu ? "Operations menu" : undefined}
      onKeyDown={event => {
        if (!menu || event.key !== "Tab") return;
        const stops = event.currentTarget.querySelectorAll<HTMLButtonElement>("button");
        const first = stops[0], last = stops[stops.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}>
      <div className="sidebar-brand"><Brand/><button type="button" className="icon menu-dismiss" onClick={closeMenu} aria-label="Close navigation"><X size={20}/></button></div>
      <div className="workspace-label"><span className="location-icon"><MapPin size={17} aria-hidden="true"/></span>
        <div><strong>{lbiRole && session.data.sector ? sectorName(session.data.sector) + ", Islamabad" : "Islamabad pilot"}</strong>
          <small>{lbiRole ? "Simulated LBI" : "Platform administrator"}</small></div>
      </div>
      <nav aria-label="Operations navigation" ref={navigation}>{(lbiRole ? [
        { title: "Hub operations", ids: ["review", "fulfillment"] }
      ] : [
        { title: "Marketplace", ids: ["overview", "analytics", "suppliers"] },
        { title: "Casework & finance", ids: ["disputes", "ledger"] },
        { title: "Monitoring", ids: ["models", "audit"] },
      ]).map(group => <div className="nav-group" key={group.title}><p>{group.title}</p>{group.ids.map(key => {
        const { id, label, icon: Icon } = nav.find(item => item.id === key)!;
        return (
        <button data-tab-id={id} aria-current={active.id === id ? "page" : undefined} key={id} onClick={() => navigate(id)}>
          <Icon size={18} aria-hidden="true"/><span>{label}</span><ChevronRight className="nav-chevron" size={15} aria-hidden="true"/>
        </button>
      );})}</div>)}</nav>
      <div className="sidebar-footer"><FlaskConical size={18} aria-hidden="true"/><div><strong>Simulation</strong><p>Financial and fulfillment activity is simulated.</p></div></div>
    </aside>
    <div className="ops-body" inert={menu || undefined}>
      <header className="topbar">
        <div className="breadcrumb"><button ref={menuToggle} className="icon menu-toggle" aria-label="Toggle navigation" aria-expanded={menu} aria-controls="operations-navigation" onClick={() => menu ? closeMenu() : setMenu(true)}><Menu size={20}/></button>
          <span>Operations</span><ChevronRight className="breadcrumb-divider" size={14} aria-hidden="true"/><strong>{active.label}</strong>
        </div>
        <div><ThemeSwitch/><button className="action secondary compact sign-out" onClick={() => logout.mutate()} disabled={logout.isPending}><LogOut size={16} aria-hidden="true"/> Sign out</button></div>
      </header>
      <main id="content" className="ops-main" aria-labelledby="page-heading" ref={content} tabIndex={-1}>
        <StatusMessage error={logout.error}/>
        {view}
      </main>
    </div>
  </div>;
}
