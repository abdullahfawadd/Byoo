"use client";

import { useState } from "react";
import { ArrowRight, Boxes, ChevronDown, CircleCheck, ClipboardCheck, Clock3, FileCheck2, MapPin, Package, PackageCheck, Truck, Users } from "lucide-react";
import type { Fulfillment, Pool } from "@byoo/contracts";
import { Badge, Data, Empty, Heading, LocalTime, Metric, Money, Panel, StatusMessage, Table, WorkspaceTabs } from "./ui";
import { sectorName, shortId, useOperation, useRecords } from "../lib/operations";

export function LbiQueue({ openFulfillment }: { openFulfillment: () => void }) {
  const pools = useRecords<Pool[]>("/lbi/pools/pending");
  const action = useOperation();
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [sort, setSort] = useState("deadline");
  function submit(pool: Pool, approve: boolean) {
    setMessage("");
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
    <Heading title="Approval queue" description="Review buying pools that reached the minimum quantity in your sector."
      actions={<button className="action secondary" onClick={openFulfillment}>View fulfillment <ArrowRight size={16} aria-hidden="true"/></button>}/>
    <StatusMessage error={action.error} success={message}/>
    <Data query={pools}>{items => <>
      <div className="metrics three">
        <Metric label="Pools to review" value={items.length} icon={<ClipboardCheck size={19}/>} tone={items.length ? "attention" : undefined}/>
        <Metric label="Pledged units" value={items.reduce((sum, pool) => sum + pool.currentQuantity, 0)} icon={<Boxes size={19}/>}/>
        <Metric label="Participants across pools" value={items.reduce((sum, pool) => sum + pool.participants, 0)} icon={<Users size={19}/>}/>
      </div>
      <Panel title="Pools awaiting review" actions={<label className="filter">Sort by<select value={sort} onChange={event => setSort(event.target.value)}>
        <option value="deadline">Earliest deadline</option><option value="quantity">Most pledged units</option></select></label>}>
        {!items.length && <Empty>No pools are waiting for approval.</Empty>}
        {items.toSorted((a,b) => sort === "quantity" ? b.currentQuantity - a.currentQuantity :
          (a.checkoutDeadline || "~").localeCompare(b.checkoutDeadline || "~")).map(pool => <article className="queue-record" data-pool-id={pool.id} key={pool.id}>
          <div className="record-title"><div className="record-identity"><span className="record-icon"><Package size={22} aria-hidden="true"/></span>
            <div><p className="eyebrow">{sectorName(pool.sector)} · {shortId(pool.id)}</p><h3>{pool.product.name}</h3></div>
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
            {pool.checkoutDeadline && <p className="queue-deadline"><Clock3 size={16} aria-hidden="true"/> <span>Checkout deadline <LocalTime value={pool.checkoutDeadline}/></span></p>}
            {rejecting === pool.id ? <form className="inline-form rejection-form" onSubmit={event => { event.preventDefault(); submit(pool, false); }}>
              <label>Reason for rejection<textarea required maxLength={1000} value={reason} onChange={e => setReason(e.target.value)}/></label>
              <p>Rejecting the pool reverses all simulated holds.</p>
              <div className="actions"><button className="action destructive" disabled={action.isPending || !reason.trim()}>Confirm rejection</button>
                <button className="action secondary" type="button" disabled={action.isPending} onClick={() => setRejecting(null)}>Cancel</button></div>
            </form> : <div className="actions"><button className="action secondary" onClick={() => { setReason(""); setRejecting(pool.id); }} disabled={action.isPending}>Reject pool</button>
              <button className="action" onClick={() => submit(pool, true)} disabled={action.isPending}><CircleCheck size={17} aria-hidden="true"/> Approve pool</button></div>}
          </div>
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

function Inspection({ shipment }: { shipment: Fulfillment }) {
  const action = useOperation();
  return <form className="inspection inline-form" onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    action.mutate({ path: "/lbi/verify-hub-arrival", body: {
      fulfillmentId: shipment.id, inspectedUnits: Number(fields.get("units")),
      packagingIntact: fields.has("packaging"), sealVerified: fields.has("seal"), quantityMatches: fields.has("quantity"),
    } });
  }}>
    <fieldset><legend>Hub arrival inspection</legend>
      <label className="check"><input name="packaging" type="checkbox"/> Packaging intact</label>
      <label className="check"><input name="seal" type="checkbox"/> Seal verified</label>
      <label className="check"><input name="quantity" type="checkbox"/> Quantity matches the manifest</label>
    </fieldset>
    <label>Units inspected<input type="number" name="units" min="0" step="1" required placeholder={String(shipment.quantity)}/></label>
    <button className="action" disabled={action.isPending}>Record inspection</button>
    <StatusMessage error={action.error}/>
  </form>;
}

function Handover({ orderId }: { orderId: string }) {
  const action = useOperation();
  return <form className="handover" onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get("pass"));
    form.reset();
    action.mutate({ path: "/lbi/verify-handover", body: { orderId, code } });
  }}>
    <label><span className="sr-only">Four-digit pickup pass for order {shortId(orderId)}</span>
      <input type="password" name="pass" maxLength={4} pattern="[0-9]{4}" inputMode="numeric" autoComplete="off" placeholder="4 digits" required/></label>
    <button className="action secondary compact" disabled={action.isPending}>Verify pass</button>
    <StatusMessage error={action.error}/>
  </form>;
}

function Shipment({ item }: { item: Fulfillment }) {
  const advance = useOperation();
  const reconcile = useOperation<Reconciliation>();
  const [open, setOpen] = useState(false);
  const atHub = item.status === "AT_HUB";
  const settled = item.status === "SETTLED";
  const confirm = item.status === "CREATED";
  const action = confirm ? "confirm" : "dispatch";
  const currentStage = fulfillmentStages.findIndex(stage => stage.id === item.status);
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
      <dl className="facts"><div><dt>Hub</dt><dd>{item.pool.hub.name}</dd></div><div><dt>Purchase order created</dt><dd><LocalTime value={item.createdAt}/></dd></div></dl>
      {(confirm || item.status === "CONFIRMED") && <button className="action" disabled={advance.isPending} onClick={() =>
        advance.mutate({ path: "/lbi/orders/" + item.id + "/" + action })}>{confirm ? "Confirm purchase order" : "Simulate dispatch"}</button>}
      <StatusMessage error={advance.error}/>
      {item.status === "DISPATCHED" && <Inspection shipment={item}/>}
      {(atHub || settled) && <>
        <h3>Consumer handovers</h3>
        {item.orders?.length ? <Table labels={["Order", "Consumer", "Units", "Collection"]}>{item.orders.map(order =>
          <tr key={order.id} data-order-id={order.id}><td title={order.id}>{shortId(order.id)}</td><td>{order.consumerName || "Consumer"}</td><td>{order.quantity}</td>
            <td>{atHub && order.status === "READY_FOR_PICKUP" ? <Handover orderId={order.id}/> : <Badge value={order.status}/>}</td></tr>)}</Table> :
          <Empty>No consumer orders are attached to this shipment.</Empty>}
        <h3>Simulated settlement</h3>
        <p className="meta">Settlement requires a passed inspection, cleared handovers and resolved disputes.</p>
        <button className="action secondary" disabled={reconcile.isPending} onClick={() => reconcile.mutate({
          path: "/lbi/settle", body: { poolId: item.pool.id }, idempotencyKey: "settle-" + item.pool.id,
        })}>{settled ? "View reconciliation" : "Reconcile settlement"}</button>
        <StatusMessage error={reconcile.error}/>
        {reconcile.data && <dl className="facts money-facts">{([
          ["Consumer hold released", reconcile.data.consumerHold], ["Supplier", reconcile.data.supplier], ["LBI earnings", reconcile.data.lbi],
          ["Platform fees", reconcile.data.platform], ["Residual", reconcile.data.residual],
        ] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd><Money value={value}/></dd></div>)}</dl>}
      </>}
    </div>}</div>
  </article>;
}

export function FulfillmentView() {
  const orders = useRecords<Fulfillment[]>("/lbi/orders");
  const [stage, setStage] = useState("ALL");
  return <><Heading title="Fulfillment" description="Advance simulated purchase orders from supplier confirmation through collection."/>
    <Data query={orders}>{items => {
      const visible = items.filter(item => stage === "ALL" || item.status === stage);
      const options = [{ id: "ALL", label: "All orders", count: items.length }, ...fulfillmentStages.map(({ id, label }) => ({
        id, label, count: items.filter(item => item.status === id).length,
      }))];
      return <WorkspaceTabs name="fulfillment" label="Fulfillment stage" value={stage} select={setStage} options={options}>
        <Panel title="Purchase orders" detail={`${visible.length} ${visible.length === 1 ? "order" : "orders"}`}>
          {visible.length ? visible.map(item => <Shipment key={item.id} item={item}/>) : <Empty>{stage !== "ALL" ? "No purchase orders match this stage." : "No purchase orders have been created."}</Empty>}
        </Panel>
      </WorkspaceTabs>;
    }}</Data></>;
}
