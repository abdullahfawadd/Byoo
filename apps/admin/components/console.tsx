"use client";

import { Activity, ArrowLeftRight, BarChart3, Boxes, ClipboardCheck, Database, FileCheck2, HandCoins, History, LayoutDashboard, LockKeyhole, Menu, Moon, PackageCheck, Sun } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { partnerMarkPaths } from "@byoo/design";
import { sectors } from "@byoo/contracts";
import type { User } from "@byoo/contracts";
import { useEffect, useSyncExternalStore, useState } from "react";
import { api, ApiError, errorText } from "../lib/api";
import { AnalyticsView, AuditView, DashboardView, DisputesView, LedgerView, MLView, SuppliersView } from "./platform";
import { FulfillmentView, LbiQueue } from "./lbi";

const platform = [
  { id:"overview", label:"Overview", icon:LayoutDashboard, page:DashboardView },
  { id:"analytics", label:"Sector analytics", icon:BarChart3, page:AnalyticsView },
  { id:"suppliers", label:"Supplier catalog", icon:Boxes, page:SuppliersView },
  { id:"ledger", label:"Simulated ledger", icon:HandCoins, page:LedgerView },
  { id:"disputes", label:"Dispute queue", icon:FileCheck2, page:DisputesView },
  { id:"models", label:"ML monitoring", icon:Activity, page:MLView },
  { id:"audit", label:"Audit log", icon:History, page:AuditView },
];
const lbi = [
  { id:"review", label:"Approval queue", icon:ClipboardCheck, page:LbiQueue },
  { id:"fulfillment", label:"Fulfillment", icon:PackageCheck, page:FulfillmentView },
];
const subscribe=(callback:()=>void)=>{window.addEventListener("byoo-theme",callback);return ()=>window.removeEventListener("byoo-theme",callback);};
const theme=()=>document.documentElement.dataset.theme??(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");

function Brand() {
  return <div className="admin-brand"><svg width="37" height="37" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#5144e8"/><path d={partnerMarkPaths[0]} fill="#fff"/><path d={partnerMarkPaths[1]} fill="#d9f36a"/></svg><strong>byoo<span>.</span></strong><small>OPERATIONS</small></div>;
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

function Login() {
  const client=useQueryClient();
  const [phone,setPhone]=useState("");
  const [otp,setOtp]=useState("");
  const challenge=useMutation({mutationFn:()=>api<{challengeId:string}>("/auth/request-otp",{method:"POST",body:{phone:phone.trim()}})});
  const signIn=useMutation({mutationFn:()=>api<{user:User}>("/auth/verify-otp",{method:"POST",body:{phone:phone.trim(),otp,challengeId:challenge.data?.challengeId,client:"web"}}),
  onSuccess:({user})=>client.setQueryData(["operations-user"],user)});
  return <main id="content" className="login-screen"><div className="login-poster"><Brand/><div className="poster-copy"><p className="overline">ISLAMABAD · ACADEMIC DEMO</p><h1>Marketplace<br/>operations.</h1><p>Oversee pool approvals, neighborhood fulfillment and the simulated ledger.</p></div><PilotMap/><p className="poster-footer"><Database size={16}/> Islamabad pilot</p></div>
  <section className="login-card"><LockKeyhole size={28}/><p className="overline">AUTHORIZED ACCESS</p><h2>Sign in to Byoo Operations</h2><p>Use your assigned platform or simulated LBI phone number.</p>
    <form onSubmit={event=>{event.preventDefault();if(challenge.isSuccess)signIn.mutate();else challenge.mutate();}}>
      {!challenge.isSuccess?<label>Phone number<input value={phone} onChange={event=>setPhone(event.target.value)} autoComplete="tel" type="tel" placeholder="+92 300 0000000" required/></label>:
      <label>Verification code<input value={otp} onChange={event=>setOtp(event.target.value.replace(/\D/g,""))} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required/></label>}
      <button className="action" disabled={challenge.isPending||signIn.isPending}>{challenge.isSuccess?"Verify code":"Send code"}</button>
      {challenge.isSuccess&&<button className="action secondary" type="button" onClick={()=>{challenge.reset();signIn.reset();setOtp("");}}>Change number</button>}
      {(challenge.isError||signIn.isError)&&<p className="danger" role="alert">{errorText(signIn.error??challenge.error)}</p>}
    </form></section></main>;
}

export function Console() {
  const client=useQueryClient();
  const [selected,setSelected]=useState("");
  const [menu,setMenu]=useState(false);
  const currentTheme=useSyncExternalStore(subscribe,theme,()=>"light");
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
  const session=useQuery({queryKey:["operations-user"],queryFn:async()=>{
    try{return await api<User>("/auth/me");}catch(error){
      if(error instanceof ApiError && error.status===401)return null;
      throw error;
    }
  },retry:false});
  const logout=useMutation({mutationFn:()=>api("/auth/logout",{method:"POST",body:{}}),onSuccess:()=>{client.clear();client.setQueryData(["operations-user"],null);setSelected("");}});
  function toggleTheme() {
    document.documentElement.dataset.theme=currentTheme==="dark"?"light":"dark";
    try { localStorage.setItem("byoo-operations-theme", document.documentElement.dataset.theme); } catch {}
    window.dispatchEvent(new Event("byoo-theme"));
  }
  if(session.isPending) return <main id="content" className="surface status-page"><Brand/><p role="status">Checking your session…</p></main>;
  if(session.isError) return <main id="content" className="surface status-page"><Brand/><p role="alert" className="danger">{errorText(session.error)}</p><button className="action" onClick={()=>{void session.refetch();}}>Retry</button></main>;
  if(!session.data)return <Login/>;
  if(session.data.role==="CONSUMER")return <main id="content" className="surface status-page"><Brand/><h1>Operations access required</h1><p>Sign in with your assigned platform or simulated LBI account.</p><button className="action" onClick={()=>logout.mutate()}>Sign out</button></main>;
  const lbiRole=session.data.role==="LBI_ADMIN";
  const nav=lbiRole?lbi:platform;
  const active=nav.find(item=>item.id===selected)??nav[0]!;
  const Page=active.page;
  return <div className="ops-shell"><aside className={`sidebar ${menu?"open":""}`}>
    <Brand/><div className="workspace-label"><span className="presence"/><div><strong>Islamabad{lbiRole && session.data.sector ? " · " + session.data.sector.replace("BLUE_AREA", "Blue Area") : ""}</strong><small>{lbiRole?"Simulated LBI":"Platform administrator"}</small></div></div>
    <nav aria-label="Operations navigation">{nav.map(({id,label,icon:Icon})=><button data-tab-id={id} aria-current={active.id===id?"page":undefined} key={id} onClick={()=>{setSelected(id);setMenu(false);}}><Icon size={18}/>{label}</button>)}</nav>
    <div className="sidebar-footer"><span className="sim-label">SIMULATION</span><p>Financial and fulfillment activity stays inside the academic demo.</p></div>
  </aside><div className="ops-body"><header className="topbar"><div><button className="icon menu-toggle" aria-label="Toggle navigation" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu size={20}/></button><span>Operations</span><span aria-hidden="true">/</span><strong>{active.label}</strong></div>
    <div><button className="icon" onClick={toggleTheme} aria-label={currentTheme==="dark"?"Use light theme":"Use dark theme"}>{currentTheme==="dark"?<Sun size={19}/>:<Moon size={19}/>}</button><button className="action secondary compact" onClick={()=>logout.mutate()} disabled={logout.isPending}><ArrowLeftRight size={15}/> Sign out</button></div></header>
    <main id="content" className="ops-main">{logout.isError&&<p className="danger" role="alert">{errorText(logout.error)}</p>}<Page key={active.id}/></main></div></div>;
}
