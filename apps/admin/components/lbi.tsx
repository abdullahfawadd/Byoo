"use client";

import { useState } from "react";
import type { Fulfillment, Pool } from "@byoo/contracts";
import { formatPkr } from "@byoo/contracts";
import { Badge, Data, Empty, Heading, LocalTime, Money, Panel, StatusMessage, Table } from "./ui";
import { sectorName, shortId, useOperation, useRecords } from "../lib/operations";

export function LbiQueue() {
  const pools = useRecords<Pool[]>("/lbi/pools/pending");
  const action = useOperation();
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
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
    <Heading title="Approval queue" description="Review pools that reached their minimum quantity in your assigned sector."/>
    <StatusMessage error={action.error} success={message}/>
    <Data query={pools}>{items => <Panel title="Pools awaiting review" actions={<span className="count">{items.length}</span>}>
      {!items.length && <Empty>No pools are waiting for approval.</Empty>}
      {items.map(pool => <article className="queue-record" data-pool-id={pool.id} key={pool.id}>
        <div className="record-title"><div><p className="eyebrow">{sectorName(pool.sector)} · {shortId(pool.id)}</p>
          <h3>{pool.product.name}</h3></div><Badge value={pool.status}/></div>
        <dl className="facts"><div><dt>Pledged / minimum</dt><dd>{pool.currentQuantity} / {pool.targetMoq} units</dd></div>
          <div><dt>Participants</dt><dd>{pool.participants}</dd></div><div><dt>Wholesale subtotal</dt><dd>{formatPkr(pool.currentQuantity * pool.wholesalePrice)}</dd></div>
          <div><dt>Pickup hub</dt><dd>{pool.hub.name}</dd></div></dl>
        {pool.checkoutDeadline && <p className="meta">Checkout deadline · <LocalTime value={pool.checkoutDeadline}/></p>}
        {rejecting === pool.id ? <form className="inline-form" onSubmit={event => { event.preventDefault(); submit(pool, false); }}>
          <label>Reason for rejection<textarea required maxLength={1000} value={reason} onChange={e => setReason(e.target.value)}/></label>
          <p>Rejecting the pool reverses all simulated holds.</p>
          <div className="actions"><button className="action destructive" disabled={action.isPending || !reason.trim()}>Confirm rejection</button>
            <button className="action secondary" type="button" disabled={action.isPending} onClick={() => setRejecting(null)}>Cancel</button></div>
        </form> : <div className="actions"><button className="action" onClick={() => submit(pool, true)} disabled={action.isPending}>Approve pool</button>
          <button className="action secondary" onClick={() => { setReason(""); setRejecting(pool.id); }} disabled={action.isPending}>Reject pool</button></div>}
      </article>)}
    </Panel>}</Data>
  </>;
}

type Reconciliation = { supplier: number; lbi: number; platform: number; consumerHold: number; residual: number };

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
  return <article className="shipment" data-pool-id={item.pool.id} data-fulfillment-id={item.id}>
    <button className="shipment-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span><span className="eyebrow">{sectorName(item.pool.sector)} · PO {shortId(item.id)}</span>
        <strong>{item.pool.product.name}</strong><small>{item.supplier.name} · {item.quantity} units</small></span>
      <span><Badge value={item.status}/><span aria-hidden="true">{open ? "−" : "+"}</span></span>
    </button>
    {open && <div className="shipment-detail">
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
    </div>}
  </article>;
}

export function FulfillmentView() {
  const orders = useRecords<Fulfillment[]>("/lbi/orders");
  const [stage, setStage] = useState("");
  return <><Heading title="Fulfillment" description="Advance simulated purchase orders from supplier confirmation through collection."/>
    <Data query={orders}>{items => {
      const visible = items.filter(item => !stage || item.status === stage);
      return <Panel title="Purchase orders" actions={<label className="filter">Stage<select value={stage} onChange={e => setStage(e.target.value)}>
        <option value="">All stages</option>{["CREATED", "CONFIRMED", "DISPATCHED", "AT_HUB", "SETTLED"].map(s =>
          <option key={s} value={s}>{s.toLowerCase().replaceAll("_", " ")}</option>)}</select></label>}>
        {visible.length ? visible.map(item => <Shipment key={item.id} item={item}/>) : <Empty>No purchase orders match this stage.</Empty>}
      </Panel>;
    }}</Data></>;
}
