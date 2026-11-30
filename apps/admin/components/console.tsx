"use client";

import { Activity, ArrowRight, BarChart3, Boxes, ChevronRight, ClipboardCheck, FileCheck2, FlaskConical, HandCoins, History, LayoutDashboard, LockKeyhole, LogOut, MapPin, Menu, Moon, PackageCheck, Sun, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { partnerMarkPaths } from "@byoo/design";
import { sectors } from "@byoo/contracts";
import type { User } from "@byoo/contracts";
import { useEffect, useRef, useSyncExternalStore, useState } from "react";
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
    <defs><pattern id="districts" height="28" width="28" patternTransform="rotate(-32)" patternUnits="userSpaceOnUse">
      <path d="M0 28V0h28" fill="none" stroke="currentColor" strokeOpacity=".19"/></pattern></defs>
    <rect height="240" width="500" fill="url(#districts)"/>
    <path d="M-20 184L117 98l88 12 129-74 53 11L510-24M10 234l157-94 92-2 106-65 161 33" stroke="currentColor" strokeOpacity=".38" fill="none"/>
    {sectors.map(s => {
      const x = 38 + (s.lng - 72.9757) * 3820;
      const y = 25 + (33.722 - s.lat) * 3370;
      return <g key={s.id} transform={"translate(" + x + " " + y + ")"}><circle r="12" fill="none" stroke="currentColor" opacity=".42"/>
        <circle r="3.5" fill="currentColor"/><text x="10" y="-10">{s.label}</text></g>;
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
  const [phone,setPhone]=useState("");
  const [otp,setOtp]=useState("");
  const challenge=useMutation({mutationFn:()=>api<{challengeId:string}>("/auth/request-otp",{method:"POST",body:{phone:phone.trim()}})});
  const signIn=useMutation({mutationFn:()=>api<{user:User}>("/auth/verify-otp",{method:"POST",body:{phone:phone.trim(),otp,challengeId:challenge.data?.challengeId,client:"web"}}),
  onSuccess:({user})=>client.setQueryData(["operations-user"],user)});
  return <main id="content" className="login-screen">
    <div className="login-poster"><Brand/>
      <div className="poster-copy"><h1>Marketplace<br/>operations.</h1><p>Manage buying pools, neighborhood fulfillment and the simulated ledger.</p></div>
      <PilotMap/><p className="poster-footer"><MapPin size={16}/> Islamabad pilot</p>
    </div>
    <div className="login-content">
      <div className="login-theme"><ThemeSwitch/></div>
      <section className="login-card" aria-labelledby="sign-in-heading">
        <span className="login-icon"><LockKeyhole size={23} aria-hidden="true"/></span>
        <h2 id="sign-in-heading">Sign in to Byoo Operations</h2>
        <p>{challenge.isSuccess ? <>Enter the six-digit code for <strong>{phone.trim()}</strong>.</> : "Use your assigned platform or simulated LBI phone number."}</p>
        <form onSubmit={event=>{event.preventDefault();if(challenge.isSuccess)signIn.mutate();else challenge.mutate();}}>
          {!challenge.isSuccess?<label>Phone number<input value={phone} onChange={event=>setPhone(event.target.value)} autoComplete="tel" type="tel" placeholder="+92 300 0000000" required/></label>:
          <label>Verification code<input value={otp} onChange={event=>setOtp(event.target.value.replace(/\D/g,""))} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required/></label>}
          <button className="action" disabled={challenge.isPending||signIn.isPending}>{challenge.isSuccess?"Verify code":"Send code"}<ArrowRight size={16} aria-hidden="true"/></button>
          {challenge.isSuccess&&<button className="action secondary" type="button" onClick={()=>{challenge.reset();signIn.reset();setOtp("");}}>Change number</button>}
          <StatusMessage error={signIn.error ?? challenge.error}/>
        </form>
      </section>
      <p className="login-environment"><FlaskConical size={15} aria-hidden="true"/> Academic simulation</p>
    </div>
  </main>;
}

export function Console() {
  const client=useQueryClient();
  const [selected,setSelected]=useState("");
  const [menu,setMenu]=useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    const ended = () => {
      client.removeQueries({ queryKey: ["operations"] });
      client.setQueryData(["operations-user"], null);
      setSelected("");
      setMenu(false);
    };
    window.addEventListener("byoo-session-ended", ended);
    return () => window.removeEventListener("byoo-session-ended", ended);
  }, [client]);
  useEffect(() => {
    if (!menu) return;
    navigation.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.focus();
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") closeMenu();
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [menu]);
  const session=useQuery({queryKey:["operations-user"],queryFn:async()=>{
    try{return await api<User>("/auth/me");}catch(error){
      if(error instanceof ApiError && error.status===401)return null;
      throw error;
    }
  },retry:false});
  const logout=useMutation({mutationFn:()=>api("/auth/logout",{method:"POST",body:{}}),onSuccess:()=>{client.clear();client.setQueryData(["operations-user"],null);setSelected("");setMenu(false);}});
  function closeMenu() {
    setMenu(false);
    menuToggle.current?.focus();
  }
  function navigate(id: string) {
    setSelected(id);
    setMenu(false);
    content.current?.focus();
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
  else if (active.id === "review") view = <LbiQueue openFulfillment={() => navigate("fulfillment")}/>;
  else {
    const Page = active.page;
    view = <Page key={active.id}/>;
  }
  return <div className="ops-shell">
    {menu && <button className="menu-scrim" type="button" onClick={closeMenu} tabIndex={-1} aria-label="Close navigation"/>}
    <aside id="operations-navigation" className={`sidebar ${menu ? "open" : ""}`}>
      <div className="sidebar-brand"><Brand/><button type="button" className="icon menu-dismiss" onClick={closeMenu} aria-label="Close navigation"><X size={20}/></button></div>
      <div className="workspace-label"><span className="location-icon"><MapPin size={17} aria-hidden="true"/></span>
        <div><strong>{lbiRole && session.data.sector ? sectorName(session.data.sector) + ", Islamabad" : "Islamabad pilot"}</strong>
          <small>{lbiRole ? "Simulated LBI" : "Platform administrator"}</small></div>
      </div>
      <nav aria-label="Operations navigation" ref={navigation}>{nav.map(({id,label,icon:Icon}) => (
        <button data-tab-id={id} aria-current={active.id === id ? "page" : undefined} key={id} onClick={() => navigate(id)}>
          <Icon size={18} aria-hidden="true"/><span>{label}</span><ChevronRight className="nav-chevron" size={15} aria-hidden="true"/>
        </button>
      ))}</nav>
      <div className="sidebar-footer"><FlaskConical size={18} aria-hidden="true"/><div><strong>Simulation</strong><p>Financial and fulfillment activity is simulated.</p></div></div>
    </aside>
    <div className="ops-body">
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
