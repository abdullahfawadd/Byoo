"use client";

import { useState } from "react";
import { ChevronDown, Database, ExternalLink, FileClock, FileText, Fingerprint, Search } from "lucide-react";
import type { AIOverview, AuditRecord, Category, Dispute, DisputeResolution, ModelMetrics, Product, SupplierOffer } from "@byoo/contracts";
import { formatPkr } from "@byoo/contracts";
import { Badge, Data, Empty, Heading, LocalTime, Metric, Money, Panel, StatusMessage, Table, WorkspaceTabs } from "./ui";
import { sectorName, shortId, useOperation, useRecords } from "../lib/operations";

function NewProduct() {
  const categories = useRecords<Category[]>("/catalog/categories");
  const create = useOperation<Product>();
  return <Data query={categories}>{items => <form className="catalog-form" onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const body = Object.fromEntries(values);
    create.mutate({ path: "/admin/catalog/products", body: {
      ...body, retailPrice: Number(body.retailPrice), wholesalePrice: Number(body.wholesalePrice),
      targetMoq: Number(body.targetMoq), durationHours: Number(body.durationHours),
    } }, { onSuccess: () => form.reset() });
  }}>
    <div className="form-grid">
      <label>Product name<input name="name" minLength={2} maxLength={120} required/></label>
      <label>SKU<input name="sku" pattern="[A-Z0-9\-]{3,40}" placeholder="ATTA-10KG" title="3 to 40 uppercase letters, digits or hyphens" required/></label>
      <label>Category<select name="categoryId" required defaultValue=""><option value="" disabled>Select category</option>
        {items.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Unit / pack<input name="unit" maxLength={80} placeholder="5 kg bag" required/></label>
      <label>Retail benchmark (paisa)<input type="number" name="retailPrice" min={1} max={1000000} step={1} required/></label>
      <label>Wholesale price (paisa)<input type="number" name="wholesalePrice" min={1} max={1000000} step={1} required/></label>
      <label>Minimum units<input type="number" name="targetMoq" min={1} max={1000} step={1} required/></label>
      <label>Pool duration<select name="durationHours"><option value="48">48 hours</option><option value="72">72 hours</option></select></label>
    </div>
    <label>Description<textarea name="description" maxLength={1000}/></label>
    <button className="action" disabled={create.isPending}>{create.isPending ? "Creating product…" : "Create product"}</button>
    <StatusMessage error={create.error} success={create.data && create.data.name + " added to the catalogue."}/>
  </form>}</Data>;
}

export function SuppliersView() {
  const offers = useRecords<SupplierOffer[]>("/admin/suppliers");
  const products = useRecords<Product[]>("/catalog/products");
  const [active, setActive] = useState("offers");
  const [search, setSearch] = useState("");
  return <><Heading title="Supplier catalogue" description="Inspect simulated supplier stock and configure products for buying pools."/>
    <WorkspaceTabs name="catalogue" label="Catalogue sections" value={active} select={setActive}
      options={[{ id: "offers", label: "Supplier stock" }, { id: "products", label: "Product catalogue" }, { id: "create", label: "Create product" }]}>
    {active === "create" ? <Panel title="Create catalogue product" detail="Enter prices as whole paisa. One rupee equals 100 paisa."><NewProduct/></Panel> :
      <Panel title={active === "offers" ? "Supplier stock" : "Product catalogue"} actions={<label className="filter search"><span className="sr-only">Search catalogue</span><Search size={16} aria-hidden="true"/><input type="search" placeholder="Search catalogue" value={search} onChange={e => setSearch(e.target.value)}/></label>}>
        {active === "offers" ? <Data query={offers}>{items => {
          const rows = items.filter(o => (o.supplierName + " " + o.productName).toLowerCase().includes(search.toLowerCase()));
          return rows.length ? <Table labels={["Supplier", "Product", "Stock / MOQ", "Wholesale", "SLA rating", "Availability"]}>{rows.map(o =>
            <tr key={o.id}><th scope="row">{o.supplierName}<small>{o.lat.toFixed(3)}°, {o.lng.toFixed(3)}°</small></th><td>{o.productName}</td>
              <td>{o.stock} / {o.targetMoq}</td><td>{formatPkr(o.wholesalePrice)}</td><td>{o.slaRating.toFixed(1)} / 5</td><td><Badge value={o.active ? "ACTIVE" : "INACTIVE"}/></td></tr>)}</Table> :
            <Empty>No supplier offers match your search.</Empty>;
        }}</Data> : <Data query={products}>{items => {
          const rows = items.filter(p => (p.name + " " + p.sku).toLowerCase().includes(search.toLowerCase()));
          return rows.length ? <Table labels={["Product", "Category", "Pack", "MOQ", "Retail", "Wholesale"]}>{rows.map(p =>
            <tr key={p.id}><th scope="row">{p.name}<small>{p.sku}</small></th><td>{p.category.name}</td><td>{p.unit}</td><td>{p.targetMoq}</td>
              <td>{formatPkr(p.retailPrice)}</td><td>{formatPkr(p.wholesalePrice)}</td></tr>)}</Table> : <Empty>No products match your search.</Empty>;
        }}</Data>}
      </Panel>}</WorkspaceTabs>
  </>;
}

function Case({ item, expanded }: { item: Dispute; expanded: boolean }) {
  const [notice, setNotice] = useState("");
  const action = useOperation<Dispute>(result => {
    setNotice(result.status === "RESOLVED" ? "Dispute resolved. The decision has been recorded." : "Review started.");
  });
  const [resolution, setResolution] = useState<DisputeResolution>("NO_REFUND");
  const open = item.status === "OPEN";
  const evidence = item.evidenceUrl && /^https?:\/\//i.test(item.evidenceUrl) ? item.evidenceUrl : null;
  return <details className="case" open={expanded || undefined} data-dispute-id={item.id} data-order-id={item.orderId}>
    <summary><span className="record-identity"><span className="record-icon"><FileText size={21} aria-hidden="true"/></span>
      <span><span className="eyebrow">Order {shortId(item.orderId)}</span><strong>{item.category.toLowerCase().replaceAll("_", " ")}</strong>
        <small>{item.consumer?.name || "Consumer"} · <LocalTime value={item.createdAt}/></small></span></span>
      <span className="record-status"><Badge value={item.status}/><ChevronDown className="record-chevron" size={18} aria-hidden="true"/></span>
    </summary>
    <div className="case-body">
      <div className="case-notes"><h3>Consumer report</h3><p>{item.description}</p>
        {evidence && <a className="text-link" href={evidence} target="_blank" rel="noopener noreferrer">View submitted evidence <ExternalLink size={14} aria-hidden="true"/></a>}
        {item.notes && <><h3>Recorded notes</h3><p>{item.notes}</p></>}
      </div>
      {item.status === "RESOLVED" ? <dl className="facts"><div><dt>Resolution</dt><dd>{item.resolution?.toLowerCase().replaceAll("_", " ")}</dd></div>
        <div><dt>Refund</dt><dd><Money value={item.refundAmount}/></dd></div><div><dt>Resolved</dt><dd>{item.resolvedAt && <LocalTime value={item.resolvedAt}/>}</dd></div></dl> :
        <form className="inline-form" key={item.status} onSubmit={e => {
          e.preventDefault();
          const values = new FormData(e.currentTarget);
          action.mutate({ path: "/admin/disputes/" + item.id + (open ? "/review" : "/resolve"), body: {
            notes: String(values.get("notes")).trim(), ...(!open && { resolution }),
            ...(!open && resolution === "PARTIAL_REFUND" && { damagedQuantity: Number(values.get("quantity")) }),
          } });
        }}>
          {!open && <label>Resolution<select aria-label="Resolution" value={resolution} onChange={e => setResolution(e.target.value as DisputeResolution)}>
            <option value="NO_REFUND">No refund</option><option value="FULL_REFUND">Full simulated refund</option>
            <option value="PARTIAL_REFUND">Partial simulated refund</option></select></label>}
          {!open && resolution === "PARTIAL_REFUND" && <label>Affected units<input name="quantity" type="number" min={1} step={1} required/></label>}
          <label>{open ? "Review notes" : "Resolution notes"}<textarea name="notes" required maxLength={2000}/></label>
          <button className="action" disabled={action.isPending}>{action.isPending ? "Saving decision…" : open ? "Start review" : "Resolve dispute"}</button>
        </form>}
      <StatusMessage error={action.error} success={notice}/>
    </div>
  </details>;
}

export function DisputesView({ selectedCase }: { selectedCase?: string } = {}) {
  const query = useRecords<Dispute[]>("/admin/disputes");
  const [filter, setFilter] = useState("ALL");
  return <><Heading title="Dispute queue" description="Review consumer reports, record decisions and issue simulated refunds."/>
    <Data query={query}>{items => {
      const rows = items.filter(item => filter === "ALL" || item.status === filter).sort((a,b) =>
        Number(b.id === selectedCase) - Number(a.id === selectedCase)
          || Number(a.status === "RESOLVED") - Number(b.status === "RESOLVED")
          || a.createdAt.localeCompare(b.createdAt));
      const options = [{ id: "ALL", label: "All cases" }, { id: "OPEN", label: "Open" },
        { id: "UNDER_REVIEW", label: "Under review" }, { id: "RESOLVED", label: "Resolved" }]
        .map(option => ({ ...option, count: option.id === "ALL" ? items.length : items.filter(item => item.status === option.id).length }));
      return <WorkspaceTabs name="cases" label="Dispute status" value={filter} options={options} select={setFilter}>
        <Panel title="Consumer disputes" detail={selectedCase && rows.some(item => item.id === selectedCase) ? "Selected case appears first." : "Unresolved cases appear first, ordered by submission time."}>
          {rows.length ? rows.map(item => <Case item={item} expanded={item.id === selectedCase} key={item.id}/>) : <Empty>{filter === "ALL" ? "No disputes have been submitted." : "No disputes match this status."}</Empty>}
        </Panel>
      </WorkspaceTabs>;
    }}</Data></>;
}

function Model({ name, model }: { name: string; model: ModelMetrics }) {
  const [dimension,setDimension]=useState("sector");
  const groups=(model.holdoutGroups??[]).filter(row=>row.dimension===dimension);
  return <details className="model"><summary><span>{name} · holdout details</span><ChevronDown className="record-chevron" size={18} aria-hidden="true"/></summary><div className="model-detail">
    <h3>Confusion matrix</h3><Table labels={["Observed", "Predicted negative", "Predicted positive"]}>
      {model.confusionMatrix.map((row, i) => <tr key={i}><th scope="row">{i === 0 ? "Negative" : "Positive"}</th>{row.map((n,j) => <td key={j}>{n}</td>)}</tr>)}
    </Table>
    {model.rocAucInterval && <p className="model-interval">ROC-AUC · 95% interval <strong>{model.rocAucInterval.lower.toFixed(3)} – {model.rocAucInterval.upper.toFixed(3)}</strong></p>}
    {!!model.holdoutGroups?.length && <div className="cohort-block"><div><h3>Holdout cohorts</h3>
      <label className="filter">Group by<select value={dimension} onChange={e=>setDimension(e.target.value)}><option value="sector">Sector</option><option value="product">Product</option></select></label></div>
      <Table labels={["Cohort","Pools","MOQ reached","Recall","F1","Brier"]}>{groups.map(g=><tr key={g.group}><th scope="row">{g.group}</th><td>{g.n.toLocaleString("en-PK")}</td><td>{(g.observedRate*100).toFixed(1)}%</td><td>{g.recall.toFixed(3)}</td><td>{g.f1.toFixed(3)}</td><td>{g.brierScore.toFixed(3)}</td></tr>)}</Table>
    </div>}
    <h3>Feature importance</h3><ol className="importance">{Object.entries(model.featureImportance).sort((a,b) => b[1] - a[1]).map(([key, weight]) =>
      <li key={key}><span>{key}</span><strong>{weight.toFixed(4)}</strong></li>)}</ol>
  </div></details>;
}

type Opportunity = { poolId: string; sector: string; productSku: string; probability: number; healthScore: number };
export function MLView() {
  const query = useRecords<AIOverview>("/admin/ai/metrics");
  const opportunities = useRecords<Opportunity[]>("/ai/hot-opportunities");
  return <><Heading title="ML monitoring" description="Synthetic holdout performance, pool viability predictions and radius decisions."/>
    <Data query={query}>{data => <>
      <div className="metrics three"><Metric label="Model version" value={data.modelVersion ?? "Unavailable"} tone="accent" icon={<Fingerprint size={19}/>}/>
        <Metric label="Dataset" value={data.datasetVersion ?? "Unavailable"} icon={<Database size={19}/>}/><Metric label="Trained" value={data.trainedAt ? <LocalTime value={data.trainedAt}/> : "Unavailable"} icon={<FileClock size={19}/>}/></div>
      <Panel title="Holdout model comparison" detail="Scores come from synthetic Islamabad pool data.">
        {Object.keys(data.models).length ? <><Table labels={["Model","ROC-AUC","PR-AUC","Precision","Recall","F1","Accuracy","Brier","Threshold"]}>
          {Object.entries(data.models).map(([name,m]) => <tr key={name}><th scope="row">{name}</th>
            {[m.rocAuc,m.prAuc,m.precision,m.recall,m.f1,m.accuracy,m.brierScore,m.threshold].map((n,i) => <td key={i}>{typeof n === "number" && Number.isFinite(n) ? n.toFixed(3) : "—"}</td>)}</tr>)}
        </Table>{Object.entries(data.models).map(([name,m]) => <Model key={name} name={name} model={m}/>)}</> : <Empty>Model metrics are currently unavailable.</Empty>}
      </Panel>
      <Panel title="Radius decisions">{data.decisions.length ? <Table labels={["Pool / time","Decision","Previous → proposed → final","Viability","Explanation"]}>
        {data.decisions.map((d,i) => <tr key={d.poolId + ":" + d.createdAt + ":" + i}><th scope="row">{shortId(d.poolId)}<small><LocalTime value={d.createdAt}/></small></th>
          <td><Badge value={d.decision}/></td><td>{d.previousRadiusKm} → {d.proposedRadiusKm} → {d.finalRadiusKm} km</td><td>{Math.round(d.probability * 100)}%</td>
          <td>{d.explanation}</td></tr>)}</Table> : <Empty>No radius decisions have been recorded.</Empty>}</Panel>
      <Panel title="Prediction history">{data.predictions.length ? <Table labels={["Pool","Time","Model","Viability","Observed outcome"]}>
        {data.predictions.map((p,i) => <tr key={p.poolId + ":" + p.createdAt + ":" + i}><th scope="row">{shortId(p.poolId)}</th><td><LocalTime value={p.createdAt}/></td>
          <td>{p.modelVersion}</td><td>{Math.round(p.probability * 100)}%</td><td>{p.outcome == null ? "Pending" : p.outcome ? "Viable" : "Unviable"}</td></tr>)}</Table> :
          <Empty>No pool predictions have been recorded.</Empty>}</Panel>
    </>}</Data>
    <Panel title="Hot opportunities" detail="Eligible forming pools ranked by predicted viability."><Data query={opportunities}>{rows => rows.length ?
      <Table labels={["Pool", "Sector", "SKU", "Viability", "Health score"]}>{rows.map(o => <tr key={o.poolId}><th scope="row">{shortId(o.poolId)}</th>
        <td>{sectorName(o.sector)}</td><td>{o.productSku}</td><td>{Math.round(o.probability * 100)}%</td><td>{o.healthScore}/100</td></tr>)}</Table> :
      <Empty>No eligible opportunities are available.</Empty>}</Data></Panel>
  </>;
}

export function AuditView() {
  const query = useRecords<AuditRecord[]>("/admin/audit-logs");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  return <><Heading title="Audit log" description="Inspect recorded state changes, operator actions and decision details."/>
    <Data query={query}>{items => {
      const rows = items.filter(r => [r.action, r.actorId, r.entityId].join(" ").toLowerCase().includes(search.toLowerCase()));
      const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 25) - 1));
      return <Panel title="Recent events" detail={`${rows.length} ${rows.length === 1 ? "event" : "events"} · Islamabad local time`} actions={<label className="filter search"><span className="sr-only">Filter audit events</span><Search size={16} aria-hidden="true"/>
        <input type="search" value={search} placeholder="Search action, actor or entity" onChange={e => { setSearch(e.target.value); setPage(0); }}/></label>}>
        {rows.length ? <><Table labels={["Time", "Action", "Actor", "Entity", "Details"]}>{rows.slice(current * 25, current * 25 + 25).map(r =>
          <tr key={r.id}><td><LocalTime value={r.createdAt}/></td><th scope="row">{r.action}</th><td>{r.actorId || "System"}</td><td>{r.entityId}</td>
            <td><details><summary>Inspect</summary><pre>{JSON.stringify(r.details, null, 2)}</pre></details></td></tr>)}</Table>
          <div className="pager"><span>{current * 25 + 1}–{Math.min(current * 25 + 25, rows.length)} of {rows.length} events</span>
            <button className="action secondary compact" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
            <button className="action secondary compact" disabled={current * 25 + 25 >= rows.length} onClick={() => setPage(current + 1)}>Next</button></div></> :
          <Empty>No events match your search.</Empty>}
      </Panel>;
    }}</Data></>;
}
