import type { UseQueryResult } from "@tanstack/react-query";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { CircleAlert, CircleCheck, Inbox, LoaderCircle } from "lucide-react";
import { formatPkr } from "@byoo/contracts";
import { errorText } from "../lib/api";

export function Heading({ title, description, actions, className }: {
  title: string; description: string; actions?: React.ReactNode; className?: string;
}) {
  return <header className={["heading", className].filter(Boolean).join(" ")}>
    <div><h1 id="page-heading">{title}</h1><p>{description}</p></div>{actions}
  </header>;
}
export function Data<T>({ query, children }: { query: UseQueryResult<T, Error>; children: (data: T) => React.ReactNode }) {
  if (query.isPending) return <div className="feedback" role="status">
    <LoaderCircle className="spinner" size={19} aria-hidden="true"/><span>Loading records…</span>
  </div>;
  if (query.isError) return <>
    <div className="feedback failed">
      <CircleAlert size={20} aria-hidden="true"/><p role="alert">{query.data === undefined ? errorText(query.error) : "Refresh failed. The last loaded records are still visible."}</p>
      <button className="action secondary compact" disabled={query.isFetching} onClick={() => { void query.refetch(); }}>{query.isFetching ? "Retrying…" : "Retry"}</button>
    </div>
    {query.data !== undefined && children(query.data)}
  </>;
  return children(query.data);
}
const statusNames: { [key: string]: string } = {
  THRESHOLD_MET: "Minimum reached",
  LBI_APPROVED: "Approved for fulfillment",
  DISPATCHED_SIMULATED: "In transit to hub",
  DELIVERED_AT_HUB: "Arrived at hub",
  PLEDGED: "Pledged",
  ESCROW_HELD: "Checkout authorized",
  READY_FOR_PICKUP: "Ready for collection",
  CANCELLED_CHECKOUT_TIMEOUT: "Checkout expired",
  CANCELLED_UNPAID: "Cancelled before payment",
  HOLD_SIMULATED: "Simulated hold",
  RELEASED_SIMULATED: "Simulated release",
  REFUNDED_SIMULATED: "Simulated refund",
  CREATED: "Supplier confirmation due",
  CONFIRMED: "Dispatch due",
  DISPATCHED: "Hub inspection due",
  AT_HUB: "At collection hub",
  SETTLED: "Settled",
};
export function Badge({ value }: { value: string }) {
  const kind = /COMPLETE|RELEASED|COLLECTED|RESOLVED|SETTLED|^ACTIVE$/.test(value) ? "good" :
    /REFUND|CANCEL|REJECT/.test(value) ? "notice" :
    /OPEN|THRESHOLD_MET|PENDING|HOLD_SIMULATED/.test(value) ? "attention" : "";
  const label = value.toLowerCase().replaceAll("_", " ");
  return <span className={`badge ${kind}`}>{statusNames[value] ?? label.charAt(0).toUpperCase() + label.slice(1)}</span>;
}
export function LocalTime({value}: {value:string}) {
  return <time dateTime={value}>{new Date(value).toLocaleString("en-PK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Karachi"})}</time>;
}
export function Table({labels,children}: {labels:string[];children:React.ReactNode}) {
  return <div className="table-scroll"><table>
    <thead><tr>{labels.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table></div>;
}
export function Money({value}: {value:number}) {return <span className="money">{formatPkr(value)} <small>SIMULATED</small></span>;}
export function WorkspaceTabs({ name, label, value, options, select, children }: {
  name: string; label: string; value: string;
  options: { id: string; label: string; count?: number }[];
  select: (value: string) => void; children: React.ReactNode;
}) {
  return <div className="workspace-tabs">
    <div className="workspace-tab-strip" data-astryx-theme="neutral">
      <TabList role="tablist" aria-label={label} value={value} onChange={select} overflow="scroll" hasDivider>
        {options.map(option => <Tab key={option.id} value={option.id} label={option.label}
          endContent={option.count === undefined ? undefined : <span className="tab-count">{option.count}</span>}
          id={name + "-tab-" + option.id} panelId={name + "-panel-" + option.id}/>)}
      </TabList>
    </div>
    {options.map(option => <div key={option.id} id={name + "-panel-" + option.id}
      aria-labelledby={name + "-tab-" + option.id} role="tabpanel" hidden={option.id !== value}
      tabIndex={option.id === value ? 0 : -1}>{option.id === value && children}</div>)}
  </div>;
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="feedback empty"><span className="empty-icon"><Inbox size={23} aria-hidden="true"/></span><p>{children}</p></div>;
}

export function Panel({ title, detail, children, actions }: {
  title: string; detail?: string; children: React.ReactNode; actions?: React.ReactNode;
}) {
  return <section className="panel">
    <div className="panel-heading"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{actions}</div>
    {children}
  </section>;
}

export function Metric({ label, value, icon, tone }: {
  label: string; value: React.ReactNode; icon?: React.ReactNode; tone?: "accent" | "attention";
}) {
  return <div className={`metric ${tone ?? ""}`}>
    <div className="metric-label"><span>{label}</span>{icon && <span className="metric-icon" aria-hidden="true">{icon}</span>}</div>
    <strong>{value}</strong>
  </div>;
}

export function StatusMessage({ error, success }: { error?: unknown; success?: string }) {
  if (error) return <p role="alert" className="message error"><CircleAlert size={17} aria-hidden="true"/>{errorText(error)}</p>;
  if (success) return <p role="status" className="message success"><CircleCheck size={17} aria-hidden="true"/>{success}</p>;
  return null;
}
