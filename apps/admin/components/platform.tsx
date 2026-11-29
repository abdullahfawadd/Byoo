"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import type { Analytics, Dashboard, LedgerOverview, Sector } from "@byoo/contracts";
import { formatPkr, sectors } from "@byoo/contracts";
import { Badge, Data, Empty, Heading, LocalTime, Metric, Money, Panel, Table } from "./ui";
import { downloadCsv, sectorName, shortId, useRecords } from "../lib/operations";

export { AuditView, DisputesView, MLView, SuppliersView } from "./platform-records";

function Fills({ rows, unit = "units" }: { rows: { label: string; value: number }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map(row => row.value));
  return <div className="fills">{rows.map(row => <div className="fill-row" key={row.label}>
    <span>{row.label}</span><div className="track" aria-hidden="true"><i style={{ width: (row.value / max * 100) + "%" }}/></div>
    <strong>{row.value.toLocaleString("en-PK")} <small>{unit}</small></strong>
  </div>)}</div>;
}

export function DashboardView() {
  const dashboard = useRecords<Dashboard>("/admin/dashboard");
  return <><Heading title="Operations overview" description="Pool activity, consumer savings and demand across Islamabad."/>
    <Data query={dashboard}>{d => <>
      <div className="metrics"><Metric label="Active pools" value={d.activePools} accent/><Metric label="Pending approvals" value={d.pendingApprovals}/>
        <Metric label="Completed pools" value={d.completedPools}/><Metric label="Consumer savings · simulated" value={formatPkr(d.consumerSavings)}/></div>
      <div className="report-grid">
        <Panel title="Demand by sector" detail="Pledged units across the Islamabad pilot">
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
      return <div className="geo-map"><svg viewBox="0 0 660 350" aria-label="Islamabad demand by sector">
        <defs><pattern id="city-grid" width="27" height="27" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
          <path d="M 27 0 L 0 0 0 27" className="grid-line" fill="none"/></pattern></defs>
        <rect width="660" height="350" fill="url(#city-grid)"/>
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
      </svg></div>;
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
    <div className="weekly-chart">{rows.map(row => <div className="week" key={row.week}>
      <span>{row[field]}</span><div className="week-lane"><i style={{ height: row[field] / max * 100 + "%" }}/></div>
      <time dateTime={row.week}>{new Date(row.week + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</time>
    </div>)}</div>
  </Panel>;
}

export function AnalyticsView() {
  const report = useRecords<Analytics>("/admin/analytics");
  const [sector, setSector] = useState("");
  return <><Heading title="Sector analytics" description="Explore geographic demand, product quantities and weekly pool activity."
    actions={<a className="action secondary" href="/api/v1/admin/analytics/export" download><Download size={16}/> Export orders CSV</a>}/>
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
  const [page, setPage] = useState(0);
  const products = [...new Map(data.orders.map(o => [o.pool.product.id, o.pool.product.name])).entries()];
  const states = [...new Set(data.orders.map(o => o.ledgerState))].sort();
  const rows = data.orders.filter(o => (!sector || o.pool.sector === sector) && (!product || o.pool.product.id === product) && (!stage || o.ledgerState === stage));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / 20) - 1));
  function exportRows() {
    downloadCsv("byoo-filtered-ledger.csv", [
      ["order_id", "pool_id", "sector", "product", "quantity", "ledger_state", "net_savings_paisa", "total_paisa", "refunded_paisa", "created_at"],
      ...rows.map(o => [o.id, o.pool.id, o.pool.sector, o.pool.product.name, o.quantity, o.ledgerState, o.netSavings, o.totalPayable, o.refundedAmount, o.createdAt]),
    ]);
  }
  return <Panel title="Order ledger" actions={<button className="action secondary compact" onClick={exportRows}><Download size={15}/> Export filtered CSV</button>}>
    <div className="filters">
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
        <td>{o.pool.product.name}<small>{sectorName(o.pool.sector)} · {o.quantity} units</small></td><td><Badge value={o.ledgerState}/></td>
        <td>{formatPkr(o.totalPayable)}</td><td>{formatPkr(o.netSavings)}</td><td>{formatPkr(o.refundedAmount)}</td></tr>)}
    </Table><div className="pager"><span>{currentPage * 20 + 1}–{Math.min((currentPage + 1) * 20, rows.length)} of {rows.length} orders</span>
      <button className="action secondary compact" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
      <button className="action secondary compact" disabled={(currentPage + 1) * 20 >= rows.length} onClick={() => setPage(currentPage + 1)}>Next</button></div>
      <p className="footnote">¹ Retail benchmark less the original order total, before refunds. All amounts are simulated.</p></> :
      <Empty>No orders match these filters.</Empty>}
  </Panel>;
}

export function LedgerView() {
  const ledger = useRecords<LedgerOverview>("/admin/ledger");
  return <><Heading title="Simulated ledger" description="Review consumer holds, credited accounts and refund activity in PKR."/>
    <Data query={ledger}>{d => <>
      <div className="metrics"><Metric label="Currently held" value={formatPkr(d.totals.held)} accent/>
        <Metric label="Released" value={formatPkr(d.totals.released)}/><Metric label="Refunded" value={formatPkr(d.totals.refunded)}/>
        <Metric label="Ledger residual" value={formatPkr(d.totals.residual)}/></div>
      <Panel title="Simulated account balances"><dl className="facts money-facts">
        {([["Supplier", d.totals.supplier], ["LBI margin", d.totals.lbi], ["Platform fees", d.totals.platform]] as const)
          .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{formatPkr(value)}</dd></div>)}</dl></Panel>
      <OrderLedger data={d}/>
    </>}</Data></>;
}
