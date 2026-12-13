"use client";

import { useState } from "react";
import { ArrowRight, BarChart3, CircleCheck, ClipboardCheck, Download, HandCoins, Layers3, MapPin, RefreshCw, Search, Wallet } from "lucide-react";
import type { Analytics, Dashboard, Dispute, LedgerOverview, Sector } from "@byoo/contracts";
import { formatPkr, sectors } from "@byoo/contracts";
import { Badge, Data, Empty, Heading, LocalTime, Metric, Money, Panel, Table } from "./ui";
import { downloadCsv, sectorName, shortId, useOperation, useRecords } from "../lib/operations";

export { AuditView, DisputesView, MLView, SuppliersView } from "./platform-records";

function Fills({ rows, unit = "units" }: { rows: { label: string; value: number }[]; unit?: string }) {
  if (!rows.length) return <Empty>No demand has been recorded.</Empty>;
  const max = Math.max(1, ...rows.map(row => row.value));
  return <div className="fills">{rows.map(row => <div className="fill-row" key={row.label}>
    <span>{row.label}</span><div className="track" aria-hidden="true"><i style={{ width: (row.value / max * 100) + "%" }}/></div>
    <strong>{row.value.toLocaleString("en-PK")} <small>{unit}</small></strong>
  </div>)}</div>;
}

function PoolRegister({ dashboard }: { dashboard: Dashboard }) {
  const groups=[
    {label:"Active",value:dashboard.activePools,style:"open"},
    {label:"Completed",value:dashboard.completedPools,style:"complete"},
    {label:"Cancelled",value:dashboard.cancelledPools,style:"cancelled"}
  ];
  const total=groups.reduce((sum,g)=>sum+g.value,0);
  return <section className="pool-register" aria-labelledby="pool-register-title">
    <div className="register-title"><h2 id="pool-register-title">Pool register</h2><p>Islamabad · All sectors</p></div>
    <div className="register-figure"><strong>{total.toLocaleString("en-PK")}</strong><span>recorded pools</span></div>
    <div className="register-stages"><div className="register-track" aria-hidden="true">{groups.filter(g=>g.value>0).map(g=><i key={g.style} className={g.style} style={{flex:g.value}}/>)}</div>
      <dl>{groups.map(g=><div key={g.style}><dt><i className={g.style}/>{g.label}</dt><dd>{g.value.toLocaleString("en-PK")}</dd></div>)}</dl>
    </div>
  </section>;
}

export function DashboardView({ navigate }: { navigate: (destination: string) => void }) {
  const dashboard = useRecords<Dashboard>("/admin/dashboard");
  const disputes = useRecords<Dispute[]>("/admin/disputes");
  const refreshing = dashboard.isFetching || disputes.isFetching;
  return <>
    <Heading title="Operations overview" description="Buying activity and consumer cases across Islamabad."
      actions={<button className="action secondary compact" disabled={refreshing} onClick={() => {
        void dashboard.refetch(); void disputes.refetch();
      }}><RefreshCw className={refreshing ? "spinner" : undefined} size={15} aria-hidden="true"/>Refresh</button>}/>
    <Data query={dashboard}>{d => <>
      <PoolRegister dashboard={d}/>
      <div className="metrics">
        <Metric label="Registered users" value={d.users} icon={<Layers3 size={19}/>} tone="accent"/>
        <Metric label="Awaiting LBI approval" value={d.pendingApprovals} icon={<ClipboardCheck size={19}/>} tone={d.pendingApprovals > 0 ? "attention" : undefined}/>
        <Metric label="Household orders" value={d.orders} icon={<CircleCheck size={19}/>}/>
        <Metric label="Simulated savings" value={formatPkr(d.consumerSavings)} icon={<HandCoins size={19}/>}/>
      </div>
    </>}</Data>
    <Panel title="Cases needing attention" detail="Unresolved consumer reports, oldest first." actions={
      <button className="action secondary compact" onClick={() => navigate("disputes")}>Open dispute queue <ArrowRight size={15} aria-hidden="true"/></button>}>
      <Data query={disputes}>{records => {
        const cases = records.filter(item => item.status !== "RESOLVED").sort((a,b) => a.createdAt.localeCompare(b.createdAt));
        return cases.length ? <div className="priority-list">{cases.slice(0, 4).map(item =>
          <button className="priority-row" key={item.id} onClick={() => navigate("disputes/" + encodeURIComponent(item.id))}>
            <span className="priority-identity"><span className="eyebrow">Order {shortId(item.orderId)}</span>
              <strong>{item.category.toLowerCase().replaceAll("_", " ")}</strong></span>
            <span className="priority-age"><LocalTime value={item.createdAt}/></span>
            <Badge value={item.status}/><ArrowRight size={16} aria-hidden="true"/>
          </button>)}</div> : <div className="queue-clear"><CircleCheck size={21} aria-hidden="true"/><p>No consumer cases are waiting for review.</p></div>;
      }}</Data>
    </Panel>
    <Data query={dashboard}>{d => <>
      <div className="report-grid overview-grid">
        <Panel title="Demand by sector" detail="Pledged units, ranked by sector" actions={<button className="action secondary compact" onClick={() => navigate("analytics")}>Explore demand <ArrowRight size={15} aria-hidden="true"/></button>}>
          <Fills rows={[...d.sectorDemand].sort((a,b) => b.quantity - a.quantity).map(s => ({ label: sectorName(s.sector), value: s.quantity }))}/>
        </Panel>
        <Panel title="Marketplace totals" detail="Lifetime activity">
          <dl className="totals">{([
            ["Registered users", d.users], ["Orders", d.orders], ["Pools created", d.activePools + d.cancelledPools + d.completedPools],
            ["Cancelled pools", d.cancelledPools], ["Simulated volume", formatPkr(d.simulatedVolume)],
            ["Average completion time", d.averageCompletionHours === null ? "No completions" : d.averageCompletionHours.toFixed(1) + " h"],
            ["Synthetic pools", d.syntheticPools],
          ] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </Panel>
      </div>
    </>}</Data></>;
}

type Heatmap = { features: { geometry: { coordinates: [number, number] }; properties: Analytics["sectors"][number] }[] };
function DemandMap({ selected, select }: { selected: string; select: (value: string) => void }) {
  const map = useRecords<Heatmap>("/admin/heatmap");
  return <Panel title="Sector demand map" detail="The size of each marker reflects pledged units. Select a sector to inspect its totals.">
    <Data query={map}>{({ features }) => {
      if (!features.length) return <Empty>No sector demand data is available.</Empty>;
      const max = Math.max(1, ...features.map(f => f.properties.quantity));
      const selectedSector = features.find(feature => feature.properties.sector === selected)?.properties;
      return <div className="demand-inspector"><div className="geo-map"><svg viewBox="0 0 660 350" aria-label="Islamabad demand by sector">
        <defs><pattern id="city-grid" width="32" height="32" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
          <path d="M 32 0 L 0 0 0 32" className="grid-line" fill="none"/></pattern></defs>
        <rect width="660" height="350" fill="url(#city-grid)"/>
        <path className="map-route" d="M-8 229 102 181l94 3 138-48 67 2 114-67 150-14M-10 279l154-64 106 4 101-35 94 22 230-62"/>
        {features.map(({ geometry, properties: p }) => {
          const [lng, lat] = geometry.coordinates;
          const x = 48 + (lng - 72.9757) * 5120;
          const y = 32 + (33.722 - lat) * 4900;
          const radius = 9 + Math.sqrt(p.quantity / max) * 15;
          const activate = () => select(p.sector === selected ? "" : p.sector);
          return <g key={p.sector} transform={"translate(" + x + " " + y + ")"} className={"heat-point " + (selected === p.sector ? "selected" : "")}
            role="button" tabIndex={0} aria-pressed={selected === p.sector} aria-label={sectorName(p.sector) + ", " + p.quantity + " units"}
            onClick={activate} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); activate(); } }}>
            <circle className="heat-hit" r="26"/><circle className="halo" r={radius + 5}/><circle className="marker" r={radius}/><circle className="dot" r="3"/>
            <text textAnchor="middle" y={radius + 20}>{sectorName(p.sector)}</text>
          </g>;
        })}
      </svg></div><aside className="demand-summary" aria-live="polite">
        <span className="metric-icon"><MapPin size={18} aria-hidden="true"/></span>
        <h3>{selectedSector ? sectorName(selectedSector.sector) : "All sectors"}</h3>
        <strong>{(selectedSector ? selectedSector.quantity : features.reduce((sum, feature) => sum + feature.properties.quantity, 0)).toLocaleString("en-PK")}</strong>
        <p>Pledged units</p>
        {selectedSector && <button className="action secondary compact" onClick={() => select("")}>Clear sector</button>}
      </aside></div>;
    }}</Data>
  </Panel>;
}

function WeeklyActivity({ rows }: { rows: Analytics["weekly"] }) {
  const series = [["created", "Created"], ["completed", "Completed"], ["cancelled", "Cancelled"], ["registrations", "Registrations"]] as const;
  const [field, setField] = useState<typeof series[number][0]>("created");
  const max = Math.max(1, ...rows.map(row => row[field]));
  return <Panel title="Weekly activity" detail="Pool outcomes are grouped by the week each pool was created." actions={
    <label className="filter"><span className="sr-only">Activity series</span><select value={field} onChange={e => setField(e.target.value as typeof field)}>
      {series.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>}>
    {rows.length ? <div className="weekly-chart">{rows.map(row => <div className="week" key={row.week}>
      <span>{row[field]}</span><div className="week-lane"><i style={{ height: row[field] / max * 100 + "%" }}/></div>
      <time dateTime={row.week}>{new Date(row.week + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</time>
    </div>)}</div> : <Empty>No weekly activity has been recorded.</Empty>}
  </Panel>;
}

export function AnalyticsView() {
  const report = useRecords<Analytics>("/admin/analytics");
  const [sector, setSector] = useState("");
  return <><Heading title="Sector analytics" description="Explore geographic demand, product quantities and weekly pool activity."
    actions={<a className="action secondary" href="/api/v1/admin/analytics/export" download><Download size={16} aria-hidden="true"/> Export orders CSV</a>}/>
    <DemandMap selected={sector} select={setSector}/>
    <Data query={report}>{r => <>
      <Panel title="Sector performance" actions={<label className="filter">Sector<select value={sector} onChange={e => setSector(e.target.value)}>
        <option value="">All sectors</option>{r.sectors.map(s => <option key={s.sector} value={s.sector}>{sectorName(s.sector)}</option>)}</select></label>}>
        <Table labels={["Sector", "Pools", "Pledged units", "MOQ share / hour", "Net savings"]}>
          {r.sectors.filter(s => !sector || s.sector === sector).map(s => <tr key={s.sector}><th scope="row">{sectorName(s.sector)}</th>
            <td>{s.pools}</td><td>{s.quantity}</td><td>{(s.averageJoiningVelocity * 100).toFixed(2)}%</td><td><Money value={s.netSavings}/></td></tr>)}
        </Table>
      </Panel>
      <div className="report-grid"><WeeklyActivity rows={r.weekly}/><Panel title="Product demand" detail="Pledged units across all sectors">
        <Fills rows={[...r.products].sort((a,b) => b.quantity - a.quantity).map(p => ({ label: p.name, value: p.quantity }))}/>
      </Panel></div>
    </>}</Data></>;
}

function OrderLedger({ data }: { data: LedgerOverview }) {
  const [sector, setSector] = useState<Sector | "">("");
  const [product, setProduct] = useState("");
  const [stage, setStage] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const products = [...new Map(data.orders.map(o => [o.pool.product.id, o.pool.product.name])).entries()];
  const operation=useOperation();
  const states = [...new Set(data.orders.map(o => o.ledgerState))].sort();
  const needle = search.trim().toLowerCase();
  const rows = data.orders.filter(o => (!sector || o.pool.sector === sector) && (!product || o.pool.product.id === product) && (!stage || o.ledgerState === stage)
    && (!needle || [o.id, o.pool.id, o.paymentReference].some(ref => ref?.toLowerCase().includes(needle))));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / 20) - 1));
  function exportRows() {
    downloadCsv("byoo-filtered-ledger.csv", [
      ["order_id", "pool_id", "sector", "product", "quantity", "ledger_state", "net_savings_paisa", "total_paisa", "refunded_paisa", "created_at"],
      ...rows.map(o => [o.id, o.pool.id, o.pool.sector, o.pool.product.name, o.quantity, o.ledgerState, o.netSavings, o.totalPayable, o.refundedAmount, o.createdAt]),
    ]);
  }
  return <Panel title="Order ledger" actions={<button className="action secondary compact" onClick={exportRows}><Download size={15}/> Export filtered CSV</button>}>
    <div className="filters">
      <label className="ledger-lookup">Reference<span><Search size={15} aria-hidden="true"/><input type="search" value={search} placeholder="Order, pool or payment ref" onChange={e => { setSearch(e.target.value); setPage(0); }}/></span></label>
      <label>Sector<select value={sector} onChange={e => { setSector(e.target.value as Sector | ""); setPage(0); }}><option value="">All sectors</option>
        {sectors.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <label>Product<select value={product} onChange={e => { setProduct(e.target.value); setPage(0); }}><option value="">All products</option>
        {products.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label>Ledger state<select value={stage} onChange={e => { setStage(e.target.value); setPage(0); }}><option value="">All states</option>
        {states.map(s => <option value={s} key={s}>{s.toLowerCase().replaceAll("_", " ")}</option>)}</select></label>
    </div>
    {rows.length ? <><Table labels={["Order", "Product / sector", "State", "Payable", "Net savings¹", "Refunded"]}>
      {rows.slice(currentPage * 20, currentPage * 20 + 20).map(o => <tr key={o.id}>
        <th scope="row" title={o.id}>{shortId(o.id)}<small><LocalTime value={o.createdAt}/></small></th>
        <td>{o.pool.product.name}<small>{sectorName(o.pool.sector)} · {o.quantity} units</small></td><td><Badge value={o.ledgerState}/><small>{o.payment?"Stripe test · "+o.payment.state+" · "+o.payment.transferState:o.method?"Historical demo":"No payment"}</small>
          {o.payment&&o.paymentReference&&<div>
            {["reconcile",...(o.payment.state==="refund_pending"?["refund"]:[]),
              ...(o.pool.status==="COMPLETED"&&o.status==="COLLECTED"&&o.payment.transferState==="blocked"&&["paid","partial_refund"].includes(o.payment.state)?["transfer"]:[])].map(action=>
              <button key={action} className="action secondary compact" disabled={operation.isPending} onClick={()=>operation.mutate({path:"/admin/payments/"+action,body:{orderId:o.id}})}>{action==="reconcile"?"Sync status":"Submit test "+action}</button>)}
            {!!operation.variables?.body && (operation.variables.body as {orderId:string}).orderId===o.id&&operation.error&&<small role="alert">{operation.error.message}</small>}
          </div>}</td>
        <td>{formatPkr(o.totalPayable)}</td><td>{formatPkr(o.netSavings)}</td><td>{formatPkr(o.refundedAmount)}</td></tr>)}
    </Table><div className="pager"><span>{currentPage * 20 + 1}–{Math.min((currentPage + 1) * 20, rows.length)} of {rows.length} orders</span>
      <button className="action secondary compact" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
      <button className="action secondary compact" disabled={(currentPage + 1) * 20 >= rows.length} onClick={() => setPage(currentPage + 1)}>Next</button></div>
      <p className="footnote">¹ Retail benchmark less the original order total, before refunds. All amounts are simulated.</p></> :
      <Empty>No orders match these filters.{(sector || product || stage || search) && <button className="action secondary compact" onClick={() => {
        setSector(""); setProduct(""); setStage(""); setSearch(""); setPage(0);
      }}>Clear filters</button>}</Empty>}
  </Panel>;
}

function SandboxSummary({orders}:{orders:LedgerOverview["orders"]}){
  const payments=orders.flatMap(order=>order.payment?[order.payment]:[]);
  const paid=payments.filter(payment=>payment.paidAt);
  const amount=paid.reduce((sum,payment)=>sum+payment.amount,0);
  const refunds=paid.reduce((sum,payment)=>sum+payment.refunded,0);
  return <Panel title="Stripe sandbox">
    {!payments.length?<Empty>No Stripe test payments recorded.</Empty>:<dl className="facts money-facts">
      <div><dt>Confirmed gross</dt><dd>{formatPkr(amount)}</dd></div>
      <div><dt>Confirmed payments</dt><dd>{paid.length}</dd></div>
      <div><dt>Awaiting confirmation</dt><dd>{payments.filter(p=>!p.paidAt&&!["failed","canceled"].includes(p.state)).length}</dd></div>
      <div><dt>Refunded</dt><dd>{formatPkr(refunds)}</dd></div>
      <div><dt>Partial refunds</dt><dd>{payments.filter(p=>p.state==="partial_refund").length}</dd></div>
      <div><dt>Disputed</dt><dd>{payments.filter(p=>p.state==="disputed").length}</dd></div>
      <div><dt>Transfers</dt><dd>{payments.filter(p=>p.transferState==="transferred").length}</dd></div>
    </dl>}
  </Panel>;
}

export function LedgerView() {
  const ledger = useRecords<LedgerOverview>("/admin/ledger");
  return <><Heading title="Payments and settlement" description="Local accounting in PKR, including historical simulations. Stripe sandbox statuses reflect the last provider sync."/>
    <Data query={ledger}>{d => <>
      <div className="metrics"><Metric label="Currently held" value={formatPkr(d.totals.held)} tone="accent" icon={<Wallet size={19}/>}/>
        <Metric label="Released" value={formatPkr(d.totals.released)} icon={<CircleCheck size={19}/>}/>
        <Metric label="Refunded" value={formatPkr(d.totals.refunded)} icon={<HandCoins size={19}/>}/>
        <Metric label="Ledger residual" value={formatPkr(d.totals.residual)} icon={<BarChart3 size={19}/>} tone={d.totals.residual !== 0 ? "attention" : undefined}/></div>
      <SandboxSummary orders={d.orders}/>
      <OrderLedger data={d}/>
      <Panel title="Local accounting balances"><dl className="facts money-facts">
        {([["Supplier", d.totals.supplier], ["LBI margin", d.totals.lbi], ["Platform fees", d.totals.platform]] as const)
          .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{formatPkr(value)}</dd></div>)}</dl></Panel>
    </>}</Data></>;
}
