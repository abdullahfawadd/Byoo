import type { UseQueryResult } from "@tanstack/react-query";
import { formatPkr } from "@byoo/contracts";
import { errorText } from "../lib/api";

export function Heading({title,description,actions}: {title:string;description:string;actions?:React.ReactNode}) {
  return <div className="heading"><div><h1>{title}</h1><p>{description}</p></div>{actions}</div>;
}
export function Data<T>({query,children}: {query:UseQueryResult<T,Error>;children:(data:T)=>React.ReactNode}) {
  if(query.isPending)return <p className="feedback" role="status">Loading records…</p>;
  if(query.isError)return <div className="feedback"><p role="alert" className="danger">{errorText(query.error)}</p><button className="action secondary" onClick={()=>{void query.refetch();}}>Retry</button></div>;
  return children(query.data);
}
export function Badge({value}: {value:string}) {
  return <span className={`badge ${/COMPLETE|RELEASED|COLLECTED|RESOLVED|SETTLED/.test(value)?"good":/REFUND|CANCEL|REJECT/.test(value)?"notice":""}`}>{value.toLowerCase().replaceAll("_"," ")}</span>;
}
export function LocalTime({value}: {value:string}) {
  return <time dateTime={value}>{new Date(value).toLocaleString("en-PK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Karachi"})}</time>;
}
export function Table({labels,children}: {labels:string[];children:React.ReactNode}) {
  return <div className="table-scroll"><table><thead><tr>{labels.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
export function Money({value}: {value:number}) {return <span className="money">{formatPkr(value)} <small>SIMULATED</small></span>;}
export function Empty({children}: {children:React.ReactNode}) {return <p className="feedback">{children}</p>;}

export function Panel({ title, detail, children, actions }: {
  title: string; detail?: string; children: React.ReactNode; actions?: React.ReactNode;
}) {
  return <section className="panel">
    <div className="panel-heading"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{actions}</div>
    {children}
  </section>;
}

export function Metric({ label, value, accent = false }: {
  label: string; value: React.ReactNode; accent?: boolean;
}) {
  return <div className={accent ? "metric accent" : "metric"}><span>{label}</span><strong>{value}</strong></div>;
}

export function StatusMessage({ error, success }: { error?: unknown; success?: string }) {
  if (error) return <p role="alert" className="message error">{errorText(error)}</p>;
  if (success) return <p role="status" className="message success">{success}</p>;
  return null;
}
