"use client";

import { Activity, ArrowRight, BarChart3, Boxes, ChevronRight, ClipboardCheck, FileCheck2, FlaskConical, Search, CornerDownLeft, HandCoins, History, LayoutDashboard, LogOut, MapPin, Menu, Moon, PackageCheck, Sun, X } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { MarketCrate } from "./market-crate";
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
  { id:"ledger", label:"Payments", icon:HandCoins, page:LedgerView },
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
  return <div className="admin-brand" aria-label="Byoo Operations"><span className="ops-mark"><Image className="mark-light" src="/byoo-mark.svg" alt="" width={34} height={34}/><Image className="mark-dark" src="/byoo-mark-dark.svg" alt="" width={34} height={34}/></span><div><strong>Byoo</strong><small>Operations</small></div></div>;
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
    <header className="login-mast"><Brand/><div><Link href="/tour">Workspace tour</Link><ThemeSwitch/></div></header>
    <div className="login-poster">
      <div className="poster-copy"><p className="poster-label">Islamabad</p><h1>Marketplace<br/>operations.</h1></div>
      <figure className="packing-plate"><MarketCrate/></figure>
    </div>
    <div className="login-content">
      <section className="login-card" aria-labelledby="sign-in-heading">
        <h2 id="sign-in-heading">{challenge.isSuccess ? "Check your inbox" : "Staff sign-in"}</h2>
        <p>{challenge.isSuccess ? <>Enter the six-digit code sent to <strong>{address}</strong>.</> : "Use the email address assigned to your platform or LBI account."}</p>
        <form onSubmit={event=>{event.preventDefault();if(challenge.isSuccess)signIn.mutate();else challenge.mutate();}}>
          {!challenge.isSuccess?<label>Email address<input value={email} onChange={event=>setEmail(event.target.value)} autoComplete="email" type="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" required disabled={challenge.isPending}/></label>:
          <label>Verification code<input value={otp} onChange={event=>setOtp(event.target.value.replace(/\D/g,""))} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required readOnly={signIn.isPending}/></label>}
          <button className="action" disabled={challenge.isPending||signIn.isPending}>{signIn.isPending?"Verifying…":challenge.isPending?"Sending code…":challenge.isSuccess?"Verify code":"Send code"}<ArrowRight size={16} aria-hidden="true"/></button>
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
  const [search,setSearch]=useState("");
  const finder=useRef<HTMLDialogElement>(null);
  function openFinder() {
    if (!finder.current || finder.current.open) return;
    setSearch("");
    finder.current.showModal();
    finder.current.querySelector("input")?.focus();
  }
  useEffect(() => {
    function shortcut(e:KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && finder.current) {
        e.preventDefault();
        openFinder();
      }
    }
    document.addEventListener("keydown",shortcut);
    return () => document.removeEventListener("keydown",shortcut);
  },[]);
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
    finder.current?.close();
    window.location.hash = "/" + id;
    setMenu(false);
    requestAnimationFrame(() => content.current?.focus());
    window.scrollTo({ top: 0 });
  }
  if(session.isPending) return <main id="content" className="surface status-page"><Brand/><p role="status">Checking your session…</p></main>;
  if(session.isError) return <main id="content" className="surface status-page"><Brand/><p role="alert" className="danger">{errorText(session.error)}</p><button className="action" onClick={()=>{void session.refetch();}}>Retry</button></main>;
  if(!session.data)return <Login/>;
  if(session.data.role!=="LBI_ADMIN" && session.data.role!=="PLATFORM_ADMIN")return <main id="content" className="surface status-page"><Brand/><h1>Operations access required</h1><p>Sign in with your assigned platform or simulated LBI account.</p><StatusMessage error={logout.error}/><button className="action" disabled={logout.isPending} onClick={()=>logout.mutate()}>{logout.isPending ? "Signing out…" : "Sign out"}</button></main>;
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
      <button type="button" className="finder-launch" onClick={()=>{setMenu(false);openFinder();}}><Search size={16} aria-hidden="true"/>Find a page <kbd>Ctrl K</kbd></button>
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
      <div className="sidebar-footer"><FlaskConical size={18} aria-hidden="true"/><div><strong>Simulation</strong><p>Stripe test mode and simulated fulfilment. No real funds move.</p></div></div>
    </aside>
    <dialog className="page-finder" ref={finder} aria-labelledby="finder-title" onClick={e=>{if(e.target===e.currentTarget)finder.current?.close();}}>
      <div className="finder-box">
        <div className="finder-heading"><h2 id="finder-title">Find a workspace page</h2><button className="icon" aria-label="Close page search" onClick={()=>finder.current?.close()}><X size={17}/></button></div>
        <label className="finder-input"><Search size={18}/><span className="sr-only">Search workspace pages</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search pages" onKeyDown={e=>{if(e.key==="Enter"){const found=nav.find(item=>item.label.toLowerCase().includes(search.trim().toLowerCase()));if(found)navigate(found.id);}}}/></label>
        <div className="finder-results">{nav.filter(item=>item.label.toLowerCase().includes(search.trim().toLowerCase())).map(({id,label,icon:Icon})=><button key={id} type="button" onClick={()=>navigate(id)}><Icon size={17}/>{label}<CornerDownLeft size={14}/></button>)}
        {!nav.some(item=>item.label.toLowerCase().includes(search.trim().toLowerCase()))&&<p>No matching pages.</p>}</div>
      </div>
    </dialog>
    <div className="ops-body" inert={menu || undefined}>
      <header className="topbar">
        <div className="breadcrumb"><button ref={menuToggle} className="icon menu-toggle" aria-label="Toggle navigation" aria-expanded={menu} aria-controls="operations-navigation" onClick={() => menu ? closeMenu() : setMenu(true)}><Menu size={20}/></button>
          <span>Operations</span><ChevronRight className="breadcrumb-divider" size={14} aria-hidden="true"/><strong>{active.label}</strong>
        </div>
        <div><span className="signed-in-operator" title={session.data.email ?? undefined}>{session.data.name || session.data.email}</span>
          <ThemeSwitch/><button className="action secondary compact sign-out" onClick={() => logout.mutate()} disabled={logout.isPending}><LogOut size={16} aria-hidden="true"/> {logout.isPending ? "Signing out…" : "Sign out"}</button></div>
      </header>
      <main id="content" className="ops-main" aria-labelledby="page-heading" ref={content} tabIndex={-1}>
        <StatusMessage error={logout.error}/>
        {view}
      </main>
    </div>
  </div>;
}
