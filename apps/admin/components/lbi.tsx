"use client";

import { useRef, useState } from "react";
import { ArrowRight, ChevronDown, CircleCheck, ClipboardCheck, Clock3, FileCheck2, MapPin, Package, PackageCheck, RefreshCw, Truck } from "lucide-react";
import type { Fulfillment, Order, Pool } from "@byoo/contracts";
import { Badge, Data, Empty, Heading, LocalTime, Metric, Money, Panel, StatusMessage, Table, WorkspaceTabs } from "./ui";
import { sectorName, shortId, useOperation, useRecords } from "../lib/operations";

export function LbiQueue({ openFulfillment }: { openFulfillment: () => void }) {
  const pools = useRecords<Pool[]>("/lbi/pools/pending");
  const shipments = useRecords<Fulfillment[]>("/lbi/orders");
  const action = useOperation();
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [actedPool, setActedPool] = useState<string>();
  const [sort, setSort] = useState("deadline");
  const parcels = shipments.data;
  const inspecting = parcels?.filter(shipment => shipment.status === "DISPATCHED").length;
  const handovers = parcels?.reduce((count, shipment) =>
    count + (shipment.orders?.filter(order => order.status === "READY_FOR_PICKUP").length ?? 0), 0);
  const supplierSteps = parcels?.filter(shipment => shipment.status === "CREATED" || shipment.status === "CONFIRMED").length;
  const refreshing = pools.isFetching || shipments.isFetching;
  function submit(pool: Pool, approve: boolean) {
    setMessage("");
    setActedPool(pool.id);
    action.mutate({
      path: "/lbi/pools/" + pool.id + (approve ? "/approve" : "/reject"),
      body: approve ? {} : { reason: reason.trim() },
    }, { onSuccess: () => {
      setRejecting(null);
      setReason("");
      setMessage(approve ? pool.product.name + " approved. Its purchase order is in Fulfillment." :
        pool.product.name + " rejected. Simulated holds have been reversed.");
    } });
  }
  return <>
    <Heading title="Approval queue" description="Review your sector’s buying pools and see what is due at the hub."
      actions={<button className="action secondary" disabled={refreshing} onClick={() => void Promise.all([pools.refetch(), shipments.refetch()])}>
        <RefreshCw className={refreshing ? "spinner" : undefined} size={16} aria-hidden="true"/> {refreshing ? "Refreshing…" : "Refresh queue"}
      </button>}/>
    <StatusMessage success={message}/>
    <div className="metrics lbi-workload" aria-label="Hub workload">
      <Metric label="Awaiting review" value={pools.data?.length ?? "—"} icon={<ClipboardCheck size={19}/>}/>
      <Metric label="Supplier steps" value={supplierSteps ?? "—"} icon={<Truck size={19}/>}/>
      <Metric label="Hub inspections" value={inspecting ?? "—"} icon={<PackageCheck size={19}/>}/>
      <Metric label="Awaiting collection" value={handovers ?? "—"} icon={<MapPin size={19}/>}/>
    </div>
    <div className="lbi-workload-links">
      {shipments.isError && <StatusMessage error={shipments.error}/>}
      <button className="action secondary" onClick={openFulfillment}>View fulfillment <ArrowRight size={16} aria-hidden="true"/></button>
    </div>
    <Data query={pools}>{items => <>
      {!items.some(pool => pool.id === actedPool) && <StatusMessage error={action.error}/>}
      <Panel title="Pools awaiting review" actions={<label className="filter">Sort by<select value={sort} onChange={event => setSort(event.target.value)}>
        <option value="deadline">Earliest deadline</option><option value="quantity">Most pledged units</option></select></label>}>
        {!items.length && <Empty>No pools are waiting for approval.</Empty>}
        {items.toSorted((a,b) => sort === "quantity" ? b.currentQuantity - a.currentQuantity :
          (a.checkoutDeadline ?? a.expiresAt).localeCompare(b.checkoutDeadline ?? b.expiresAt)).map(pool => <article className="queue-record" data-pool-id={pool.id} key={pool.id} aria-busy={action.isPending && actedPool === pool.id}>
          <div className="record-title"><div className="record-identity"><span className="record-icon"><Package size={22} aria-hidden="true"/></span>
            <div><p className="eyebrow" title={pool.id}>{sectorName(pool.sector)} · {shortId(pool.id)}</p><h3>{pool.product.name}</h3></div>
          </div><Badge value={pool.status}/></div>
          <div className="review-details">
            <div className="threshold-meter">
              <p>Pledged / minimum</p><strong>{pool.currentQuantity} / {pool.targetMoq} <small>units</small></strong>
              <div className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, pool.currentQuantity / pool.targetMoq * 100)}%` }}/></div>
            </div>
            <dl className="facts">
              <div><dt>Participants</dt><dd>{pool.participants}</dd></div>
              <div><dt>Wholesale subtotal</dt><dd><Money value={pool.currentQuantity * pool.wholesalePrice}/></dd></div>
              <div><dt>Pickup hub</dt><dd>{pool.hub.name}</dd></div>
            </dl>
          </div>
          <div className="queue-footer">
            <p className="queue-deadline"><Clock3 size={16} aria-hidden="true"/> <span>{pool.checkoutDeadline ? "Checkout deadline" : "Pool closes"} <LocalTime value={pool.checkoutDeadline ?? pool.expiresAt}/></span></p>
            {rejecting === pool.id ? <form className="inline-form rejection-form" onSubmit={event => { event.preventDefault(); submit(pool, false); }}>
              <label>Reason for rejection<textarea required maxLength={1000} value={reason} readOnly={action.isPending} onChange={e => setReason(e.target.value)}/></label>
              <p>Rejecting the pool reverses all simulated holds.</p>
              <div className="actions"><button className="action destructive" disabled={action.isPending || !reason.trim()}>{action.isPending && actedPool === pool.id ? "Rejecting…" : "Confirm rejection"}</button>
                <button className="action secondary" type="button" disabled={action.isPending} onClick={() => setRejecting(null)}>Cancel</button></div>
            </form> : <div className="actions"><button className="action secondary" onClick={() => { setReason(""); setRejecting(pool.id); }} disabled={action.isPending}>Reject pool</button>
              <button className="action" onClick={() => submit(pool, true)} disabled={action.isPending}><CircleCheck size={17} aria-hidden="true"/> {action.isPending && actedPool === pool.id ? "Approving…" : "Approve pool"}</button></div>}
          </div>
          {actedPool === pool.id && <StatusMessage error={action.error}/>}
        </article>)}
      </Panel>
    </>}</Data>
  </>;
}

type Reconciliation = { supplier: number; lbi: number; platform: number; consumerHold: number; residual: number };
const fulfillmentStages = [
  { id: "CREATED", label: "Created", icon: ClipboardCheck },
  { id: "CONFIRMED", label: "Confirmed", icon: FileCheck2 },
  { id: "DISPATCHED", label: "Dispatched", icon: Truck },
  { id: "AT_HUB", label: "At hub", icon: MapPin },
  { id: "SETTLED", label: "Settled", icon: PackageCheck },
] as const;

function Inspection({ shipment, announce }: { shipment: Fulfillment; announce: (message: string) => void }) {
  const action = useOperation<Fulfillment>(result => {
    if (result.status === "AT_HUB") announce(result.pool.product.name + " passed inspection and is ready for collection.");
  });
  const [packagingIntact, setPackaging] = useState(false);
  const [sealVerified, setSeal] = useState(false);
  const [quantityMatches, setMatches] = useState(false);
  const [count, setCount] = useState("");
  const inspectedUnits = Number(count);
  const validCount = count.trim() !== "" && Number.isSafeInteger(inspectedUnits) && inspectedUnits >= 0;
  const approved = validCount && inspectedUnits === shipment.quantity && packagingIntact && sealVerified && quantityMatches;
  const [reporting, setReporting] = useState(false);

  function submit() {
    if (!validCount || !(approved || reporting)) return;
    action.mutate({ path: "/lbi/verify-hub-arrival", body: { fulfillmentId: shipment.id,
      inspectedUnits, packagingIntact, sealVerified, quantityMatches } });
  }
  return <form className="inspection inline-form" aria-busy={action.isPending} onSubmit={event => { event.preventDefault(); submit(); }}>
    <fieldset disabled={action.isPending}><legend>Hub arrival inspection</legend>
      <label className="check"><input name="packaging" type="checkbox" checked={packagingIntact} onChange={e => setPackaging(e.target.checked)}/> Packaging intact</label>
      <label className="check"><input name="seal" type="checkbox" checked={sealVerified} onChange={e => setSeal(e.target.checked)}/> Seal verified</label>
      <label className="check"><input name="quantity" type="checkbox" checked={quantityMatches} onChange={e => setMatches(e.target.checked)}/> Quantity matches the manifest</label>
      <label className="inspection-count">Units inspected<input inputMode="numeric" type="number" name="units" min="0" step="1" required
        placeholder={String(shipment.quantity)} value={count} onChange={e => setCount(e.target.value)}/></label>
      <p className="meta">Manifest quantity: <strong>{shipment.quantity} units</strong>. A passing inspection unlocks pickup.</p>
    </fieldset>
    {reporting && !approved && <p className="meta">This records a failed inspection. Customer orders stay on hold.</p>}
    <div className="actions">
      <button className={"action" + (reporting && !approved ? " destructive" : "")} disabled={action.isPending || !(approved || reporting && validCount)}>
        {action.isPending ? "Recording…" : reporting && !approved ? "Confirm failed inspection" : "Record inspection"}
      </button>
      {!approved && <button type="button" className="action secondary" disabled={action.isPending} onClick={() => setReporting(value => !value)}>
        {reporting ? "Cancel report" : "Report discrepancy"}
      </button>}
    </div>
    <StatusMessage error={action.error}/>
  </form>;
}

function Handover({ orderId, announce }: { orderId: string; announce: (message: string) => void }) {
  const action = useOperation<Order>(order => announce("Collection confirmed for order " + shortId(order.id) + "."));
  const [code, setCode] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return <form className="handover" aria-busy={action.isPending} onSubmit={event => {
    event.preventDefault();
    action.mutate({ path: "/lbi/verify-handover", body: { orderId, code } }, {
      onSuccess: () => {
        setCode("");
      },
      onError: () => { input.current?.focus(); },
    });
  }}>
    <label><span className="sr-only">Four-digit pickup pass for order {shortId(orderId)}</span>
      <input ref={input} type="password" name="pass" maxLength={4} pattern="[0-9]{4}" inputMode="numeric" autoComplete="off"
        spellCheck={false} placeholder="4 digits" required readOnly={action.isPending} value={code} aria-invalid={!!action.error}
        onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ""))}/></label>
    <button className="action secondary compact" disabled={action.isPending || code.length !== 4}>{action.isPending ? "Verifying…" : "Verify pass"}</button>
    <StatusMessage error={action.error}/>
  </form>;
}

function Shipment({ item, announce }: { item: Fulfillment; announce: (message: string) => void }) {
  const advance = useOperation<Fulfillment>(result => {
    if (result.status === "CONFIRMED") announce(result.pool.product.name + " purchase order confirmed.");
    if (result.status === "DISPATCHED") announce("Simulated dispatch recorded for " + result.pool.product.name + ".");
  });
  const reconcile = useOperation<Reconciliation>();
  const [open, setOpen] = useState(false);
  const [checkingSettlement, setCheckingSettlement] = useState(false);
  const atHub = item.status === "AT_HUB";
  const settled = item.status === "SETTLED";
  const confirm = item.status === "CREATED";
  const action = confirm ? "confirm" : "dispatch";
  const currentStage = fulfillmentStages.findIndex(stage => stage.id === item.status);
  const awaitingPickup = item.orders?.filter(order => order.status === "READY_FOR_PICKUP").length;
  return <article className="shipment" data-pool-id={item.pool.id} data-fulfillment-id={item.id}>
    <button className="shipment-toggle" aria-expanded={open} aria-controls={`order-${item.id}`} onClick={() => setOpen(!open)}>
      <span className="record-identity"><span className="record-icon"><Package size={21} aria-hidden="true"/></span>
        <span><span className="eyebrow">{sectorName(item.pool.sector)} · PO {shortId(item.id)}</span>
          <strong>{item.pool.product.name}</strong><small>{item.supplier.name} · {item.quantity} units</small></span></span>
      <span className="record-status"><Badge value={item.status}/><ChevronDown className="record-chevron" size={18} aria-hidden="true"/></span>
    </button>
    <div id={`order-${item.id}`} hidden={!open}>
    {open && <div className="shipment-detail">
      <ol className="shipment-progress" aria-label="Purchase order progress">
        {fulfillmentStages.map(({ id, label, icon: Icon }, index) => {
          const current = id === item.status;
          const done = index < currentStage;
          return <li key={id} className={current ? "current" : done ? "done" : ""} aria-current={current ? "step" : undefined}>
            <span><Icon size={16} aria-hidden="true"/></span>{label}
          </li>;
        })}
      </ol>
      <dl className="facts"><div><dt>Hub</dt><dd>{item.pool.hub.name}</dd></div><div><dt>Purchase order created</dt><dd><LocalTime value={item.createdAt}/></dd></div>
        <div><dt>Wholesale subtotal</dt><dd><Money value={item.quantity * item.pool.wholesalePrice}/></dd></div></dl>
      {(confirm || item.status === "CONFIRMED") && <button className="action" disabled={advance.isPending} onClick={() =>
        advance.mutate({ path: "/lbi/orders/" + item.id + "/" + action })}>{advance.isPending ? (confirm ? "Confirming…" : "Recording dispatch…") : (confirm ? "Confirm purchase order" : "Simulate dispatch")}</button>}
      <StatusMessage error={advance.error}/>
      {item.status === "DISPATCHED" && <Inspection shipment={item} announce={announce}/>}
      {(atHub || settled) && <>
        <h3>{awaitingPickup ? `${awaitingPickup} ${awaitingPickup === 1 ? "order" : "orders"} awaiting collection` : "Collection history"}</h3>
        {item.orders?.length ? <Table labels={["Order", "Consumer", "Units", "Collection"]}>{item.orders.map(order =>
          <tr key={order.id} data-order-id={order.id}><td title={order.id}>{shortId(order.id)}</td><td>{order.consumerName || "Consumer"}<small>{order.paymentStatus}</small></td><td>{order.quantity}</td>
            <td>{atHub && order.status === "READY_FOR_PICKUP" ? <Handover orderId={order.id} announce={announce}/> : <Badge value={order.status}/>}</td></tr>)}</Table> :
          <Empty>No consumer orders are attached to this shipment.</Empty>}
        <h3>Simulated settlement</h3>
        <p className="meta">Settlement requires a passed inspection, cleared handovers and resolved disputes.</p>
        {checkingSettlement && !settled && <p className="meta">Confirm local allocations. Only a platform administrator can submit a Stripe test transfer.</p>}
        <div className="actions">
          <button className="action secondary" disabled={reconcile.isPending} onClick={() => {
            if (!settled && !checkingSettlement) { setCheckingSettlement(true); return; }
            reconcile.mutate({ path: "/lbi/settle", body: { poolId: item.pool.id }, idempotencyKey: "settle-" + item.pool.id },
              { onSuccess: () => setCheckingSettlement(false) });
          }}>{reconcile.isPending ? "Checking settlement…" : settled ? "View reconciliation" : checkingSettlement ? "Confirm settlement" : "Reconcile settlement"}</button>
          {checkingSettlement && !settled && <button type="button" className="action secondary" disabled={reconcile.isPending} onClick={() => setCheckingSettlement(false)}>Cancel</button>}
        </div>
        <StatusMessage error={reconcile.error} success={reconcile.data ? "Local balances reconciled. Check each order for transfer status." : undefined}/>
        {reconcile.data && <dl className="facts money-facts">{([
          ["Allocated total", reconcile.data.consumerHold], ["Supplier", reconcile.data.supplier], ["LBI earnings", reconcile.data.lbi],
          ["Platform fees", reconcile.data.platform], ["Residual", reconcile.data.residual],
        ] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd><Money value={value}/></dd></div>)}</dl>}
      </>}
    </div>}</div>
  </article>;
}

export function FulfillmentView() {
  const orders = useRecords<Fulfillment[]>("/lbi/orders");
  const [stage, setStage] = useState("ALL");
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState("");
  const term = filter.trim().toLowerCase();
  return <><Heading title="Fulfillment" description="Manage simulated supplier orders, hub inspections and customer collections."
    actions={<button className="action secondary" disabled={orders.isFetching} onClick={() => void orders.refetch()}>
      <RefreshCw className={orders.isFetching ? "spinner" : undefined} size={16} aria-hidden="true"/> {orders.isFetching ? "Refreshing…" : "Refresh orders"}
    </button>}/>
    <StatusMessage success={message}/>
    <Data query={orders}>{items => {
      const visible = items.filter(item => (stage === "ALL" || item.status === stage) &&
        (!term || [item.id, item.pool.id, item.pool.product.name, item.supplier.name,
          ...(item.orders ?? []).map(order => order.id)].some(value => value.toLowerCase().includes(term))));
      const options = [{ id: "ALL", label: "All orders", count: items.length }, ...fulfillmentStages.map(({ id, label }) => ({
        id, label, count: items.filter(item => item.status === id).length,
      }))];
      return <WorkspaceTabs name="fulfillment" label="Fulfillment stage" value={stage} select={setStage} options={options}>
        <Panel title="Purchase orders" detail={`${visible.length} ${visible.length === 1 ? "order" : "orders"}`}
          actions={<label className="filter"><span className="sr-only">Find purchase orders</span><input type="search" placeholder="Find product or order ID" value={filter} onChange={event => setFilter(event.target.value)}/></label>}>
          {visible.length ? visible.map(item => <Shipment key={item.id} item={item} announce={setMessage}/>) : <Empty>{term ? "No purchase orders match your search." : stage !== "ALL" ? "No purchase orders match this stage." : "No purchase orders have been created."}</Empty>}
        </Panel>
      </WorkspaceTabs>;
    }}</Data></>;
}
