"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, LockKeyhole, MapPin, ShieldCheck, UsersRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { estimateOrder, formatPkr, isActivePledge, type DisputeCategory, type Order, type PaymentMethod, type Pool, type Product, type Quote, type Sector, type Tracker, type User } from "@byoo/contracts";
import { api, ApiError, errorText } from "../lib/api";
import { RequireUser, useUser } from "./account";
import { SectorSelect } from "./discovery";
import { ProductArt, ProductGallery } from "./product-art";
import { Matrix } from "./matrix";
import { JazzCashSandbox } from "./jazzcash-sandbox";
import { useSharedPosition } from "../app/providers";

export function dateLabel(value: string) {
  return new Date(value).toLocaleString("en-PK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Karachi"});
}
const statusNames: Record<string,string> = {
  FORMING: "Gathering contributions", THRESHOLD_MET: "Minimum reached", LBI_APPROVED: "Approved for fulfillment",
  DISPATCHED_SIMULATED: "On the way to the hub", DELIVERED_AT_HUB: "Arrived at the hub",
  READY_FOR_PICKUP: "Ready for collection", PLEDGED: "Pledge recorded", COLLECTED: "Collected",
  ESCROW_HELD: "Simulated payment authorized", HOLD_SIMULATED: "Simulated payment held",
  PENDING_CHECKOUT: "Awaiting checkout", RELEASED_SIMULATED: "Simulated settlement recorded",
  REFUNDED_SIMULATED: "Simulated refund recorded", CANCELLED_UNPAID: "Cancelled unpaid",
  CANCELLED_CHECKOUT_TIMEOUT: "Checkout expired", CANCELLED_EXPIRED: "Pool expired",
  CANCELLED_MAX_RADIUS_UNVIABLE: "Pool cancelled at maximum radius", CANCELLED_LBI_REJECTED: "Pool rejected",
};
export function statusLabel(value:string) { return statusNames[value] ?? value.toLowerCase().replaceAll("_"," ").replace(/^./, first=>first.toUpperCase()); }

function useMyOrders(userId?:string) {
  return useQuery({queryKey:["my-pools",userId],enabled:!!userId,
    queryFn:({signal})=>api<Order[]>("/pools/mine",{signal}),refetchInterval:20000});
}

function useBeforeDeadline(deadline?:string|null) {
  const end = deadline ? Date.parse(deadline) : 0;
  const subscribe = useCallback((notify:()=>void) => {
    const delay = end-Date.now();
    if (delay<=0) return () => {};
    const timer = window.setTimeout(notify,delay+1);
    return () => window.clearTimeout(timer);
  },[end]);
  return useSyncExternalStore(subscribe,()=>Date.now()<end,()=>false);
}

function PriceQuote({ quote }: { quote: Quote }) {
  return <dl className="quote">
    <div><dt>Retail benchmark</dt><dd>{formatPkr(quote.retailTotal)}</dd></div>
    <div><dt>Wholesale subtotal</dt><dd>{formatPkr(quote.wholesaleSubtotal)}</dd></div>
    <div><dt>Platform fee</dt><dd>{formatPkr(quote.platformFee)}</dd></div>
    <div><dt>Total payable</dt><dd>{formatPkr(quote.totalPayable)}</dd></div>
    <div><dt>Gross savings</dt><dd>{formatPkr(quote.grossSavings)}</dd></div>
    <div className="saving"><dt>Net savings</dt><dd>{formatPkr(quote.netSavings)}</dd></div>
  </dl>;
}

function usePoolUpdates(poolId:string) {
  const client=useQueryClient();
  useEffect(()=>{
    const url=process.env.NEXT_PUBLIC_BYOO_SOCKET_URL;
    const socket=io(url, {path:url?"/socket.io":"/realtime",addTrailingSlash:!!url,withCredentials:true});
    const refresh=()=>{void client.invalidateQueries({queryKey:["pool",poolId]});void client.invalidateQueries({queryKey:["tracker",poolId]});void client.invalidateQueries({queryKey:["my-pools"]});};
    socket.on("connect",()=>{socket.emit("pool:subscribe",poolId);refresh();});
    socket.on("pool:update",refresh);
    return ()=>{socket.disconnect();};
  },[client,poolId]);
}

export function PoolDetail({ id }: {id:string}) {
  const session=useUser();
  const orders=useMyOrders(session.data?.id);
  const prior=orders.data?.find(order=>order.pool.id===id&&isActivePledge(order));
  const {data:pool,isPending,error}=useQuery({queryKey:["pool",id],queryFn:()=>api<Pool>(`/pools/${id}`),refetchInterval:15000});
  const [quantity,setQuantity]=useState(1);
  const accepting=useBeforeDeadline(pool?.expiresAt)&&pool?.status==="FORMING";
  usePoolUpdates(id);
  if(isPending)return <p role="status">Loading pool…</p>;
  if(!pool)return <p className="error" role="alert">{errorText(error)}</p>;
  const available=Math.max(0,pool.targetMoq-pool.currentQuantity);
  const validQuantity=Number.isInteger(quantity)&&quantity>=1&&(!accepting||quantity<=available);
  return <>
    <Link className="text-link back-link" href="/discover"><ArrowLeft size={16} aria-hidden="true" /> Back to discovery</Link>
    <div className="page-head market-head"><div><p className="eyebrow"><MapPin size={15} aria-hidden="true" /> {pool.sector} · {pool.synthetic?"Demonstration pool":"Islamabad"}</p><h1>{pool.product.name}</h1><p className="pool-head-meta">{pool.product.unit} <span className="chip" data-status={pool.status}>{statusLabel(pool.status)}</span></p></div><Link className="button secondary" href={`/tracker/${pool.id}`}>Open tracker <ArrowRight size={16} aria-hidden="true" /></Link></div>
    <div className="content-grid pool-detail">
      <section className="panel stack"><ProductGallery product={pool.product} />
      <div className="collective-panel stack"><p className="eyebrow"><UsersRound size={15} aria-hidden="true" /> Collective pledge</p><h2>{pool.currentQuantity} of {pool.targetMoq} units</h2>
      <Matrix quantity={pool.currentQuantity} target={pool.targetMoq} own={!prior&&accepting&&validQuantity ? quantity : 0}/>
      <p>{available} units to reach the minimum · {pool.participants} participants</p>
      {!prior&&accepting&&validQuantity&&<div className="matrix-legend"><span><i /> Group pledge</span><span><i /> Your potential contribution</span></div>}</div>
      <dl className="definition">
        <div><dt>Radius</dt><dd>{pool.radiusKm} km</dd></div>{pool.distanceKm!=null&&<div><dt>Distance</dt><dd>{pool.distanceKm.toFixed(1)} km</dd></div>}
        <div><dt>Expires</dt><dd>{dateLabel(pool.expiresAt)}</dd></div>
        <div><dt>Pool health</dt><dd>{pool.healthScore==null?"Awaiting assessment":`${pool.healthScore}/100`}</dd></div>
        <div><dt>Demo hub</dt><dd>{pool.hub.name} · {pool.hub.address}</dd></div>
      </dl></section>
      <section className="panel contribution stack"><h2>Your contribution</h2>
        {prior?<ExistingPledge order={prior} pool={pool}/>:session.isPending || (session.data && orders.isPending)?
          <p role="status">Checking your participation…</p>:
          session.isError || (session.data && orders.isError)?
          <><p className="error" role="alert">Couldn’t check your participation.</p><button type="button" className="button secondary" onClick={()=>void (session.isError?session.refetch():orders.refetch())}>Try again</button></>:<>
        {accepting&&available>0&&<label>Quantity<input type="number" min={1} max={available} step={1} value={quantity||""} onChange={e=>setQuantity(Number(e.target.value))}/></label>}
        {validQuantity?<PriceQuote quote={estimateOrder(quantity,pool.retailPrice,pool.wholesalePrice)}/>:<p role="status">Choose a whole quantity from 1 to {available} to see your quote.</p>}
        {accepting&&available>0?<RequireUser next={`/pool/${id}`}>{user=>user.sector&&user.name?<Join pool={pool} quantity={quantity} available={available} homeSector={user.sector} userId={user.id}/>:<Link className="button" href={`/profile?next=/pool/${id}`}>Complete your profile</Link>}</RequireUser>:<p className="empty">This pool is closed to new pledges.</p>}
        {accepting&&<p>Simulated checkout opens once the pool reaches its minimum.</p>}</>}
      </section>
    </div>
  </>;
}

function ExistingPledge({order,pool}: {order:Order;pool:Pool}) {
  const canCheckout=useBeforeDeadline(pool.checkoutDeadline)&&pool.status==="THRESHOLD_MET"&&order.status==="PLEDGED";
  return <div className="stack">
    <p className="success" role="status">Already joined</p>
    <dl className="definition">
      <div><dt>Your pledge</dt><dd>{order.quantity} × {pool.product.unit}</dd></div>
      <div><dt>Status</dt><dd>{canCheckout?"Checkout available":statusLabel(order.status)}</dd></div>
      <div><dt>Order total</dt><dd>{formatPkr(order.totalPayable)}</dd></div>
    </dl>
    <div className="actions">
      {canCheckout&&<Link className="button" href={`/checkout/${order.id}`}>Continue checkout</Link>}
      <Link className={canCheckout?"button secondary":"button"} href={`/my-pools#order-${order.id}`}>View your order</Link>
    </div>
  </div>;
}

function Join({pool,quantity,available,homeSector,userId}: {pool:Pool;quantity:number;available:number;homeSector:Sector;userId:string}) {
  const client=useQueryClient();
  const router=useRouter();
  const {position} = useSharedPosition();
  const key=useRef<{value:string;id:string}|null>(null);
  const submitting=useRef(false);
  const join=useMutation({mutationFn:()=>{
    const body = {poolId:pool.id,quantity,...position};
    const value = JSON.stringify(body);
    if(!key.current||key.current.value!==value)key.current={value,id:crypto.randomUUID()};
    return api<Order>("/pools/join",{method:"POST",body,idempotencyKey:key.current.id});
  },onSuccess:order=>{
    void client.invalidateQueries({queryKey:["pools"]});
    void client.invalidateQueries({queryKey:["my-pools"]});
    void client.invalidateQueries({queryKey:["pool",pool.id]});
    router.push(order.pool.status==="THRESHOLD_MET"?`/checkout/${order.id}`:"/my-pools?joined=1");
  },onError:async(error)=>{
    if(error instanceof ApiError && ["DUPLICATE_JOIN","POOL_CLOSED","INSUFFICIENT_CAPACITY"].includes(error.code)) {
      await Promise.all([client.invalidateQueries({queryKey:["my-pools",userId]}),client.invalidateQueries({queryKey:["pool",pool.id]})]);
    }
  },onSettled:()=>{submitting.current=false;}});
  return <><p>Joining radius checked from {position?"your shared location":`your home sector, ${homeSector.replace("_"," ")}`}.</p><button type="button" className="button" disabled={!Number.isInteger(quantity)||quantity<1||quantity>available||join.isPending} onClick={()=>{if(!submitting.current){submitting.current=true;join.mutate();}}}>{join.isPending?"Adding your pledge…":`Pledge ${quantity>0?quantity:""} ${quantity===1?"unit":"units"}`} <ArrowRight size={16}/></button>
  {join.isError&&<p className="error" role="alert">{errorText(join.error)}</p>}</>;
}

export function CreatePool({ user, productId }: {user:User;productId?:string}) {
  const [sector,setSector]=useState<Sector>(user.sector??"G-9");
  const [quantity,setQuantity]=useState(1);
  const [duration,setDuration]=useState(48);
  const [selected,setSelected]=useState(productId??"");
  const {position} = useSharedPosition();
  const catalog=useQuery({queryKey:["products"],queryFn:()=>api<Product[]>("/catalog/products")});
  const product=catalog.data?.find(item=>item.id===selected)??catalog.data?.[0];
  const router=useRouter();
  const client=useQueryClient();
  const request=useRef<{value:string;id:string}|null>(null);
  const existing=useQuery({queryKey:["existing-pool",sector,product?.id],queryFn:async()=>(await api<Pool[]>(`/pools/nearby?sector=${sector}`)).find(pool=>pool.product.id===product?.id&&pool.sector===sector)??null,enabled:!!product});
  const create=useMutation({mutationFn:()=>{
    const body={productId:product?.id,sector,quantity,durationHours:duration,...position};
    const value=JSON.stringify(body);
    if(!request.current||request.current.value!==value)request.current={value,id:crypto.randomUUID()};
    return api<Pool>("/pools/seed",{method:"POST",body,idempotencyKey:request.current.id});
  },onSuccess:pool=>{void client.invalidateQueries({queryKey:["pools"]});void client.invalidateQueries({queryKey:["my-pools"]});router.push(`/pool/${pool.id}`);},onError:()=>{void existing.refetch();}});
  if(!user.name||!user.sector)return <Link className="button" href={`/profile?next=${encodeURIComponent(productId?`/create?product=${productId}`:"/create")}`}>Complete your profile</Link>;
  return <><div className="page-head market-head"><div><p className="eyebrow">Islamabad demo</p><h1>Start a pool</h1></div></div>
    <div className="content-grid"><section className="panel stack"><h2>Set up your pool</h2>
    {catalog.isPending&&<p role="status">Loading eligible products…</p>}{catalog.isError&&<p className="error" role="alert">{errorText(catalog.error)}</p>}
    <form className="form" onSubmit={e=>{e.preventDefault();create.mutate();}}>
      <label>Product<select value={product?.id??""} onChange={e=>setSelected(e.target.value)}>{catalog.data?.map(item=><option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}</select></label>
      <SectorSelect value={sector} onChange={setSector}/>
      <label>Initial pledge<input type="number" step={1} min={1} max={product?.targetMoq??40} required value={quantity||""} onChange={e=>setQuantity(Number(e.target.value))}/></label>
      <label>Duration<select value={duration} onChange={e=>setDuration(Number(e.target.value))}><option value={48}>48 hours</option><option value={60}>60 hours</option><option value={72}>72 hours</option></select></label>
      {existing.data?<Link className="button" href={`/pool/${existing.data.id}`}>Join the existing pool <ArrowRight size={16}/></Link>:<button className="button" disabled={!product||existing.isPending||create.isPending}>Start simulated pool</button>}
      {create.isError&&<p className="error" role="alert">{errorText(create.error)}</p>}
    </form></section>
    <section className="panel stack"><h2>Pool terms</h2><p>One product per pool. The initial radius is 2.5 km from the selected neighborhood.</p>
    {product&&<><p>{product.targetMoq} units needed · {formatPkr(product.wholesalePrice)} per {product.unit}</p>{Number.isInteger(quantity)&&quantity>0&&quantity<=product.targetMoq&&<PriceQuote quote={estimateOrder(quantity,product.retailPrice,product.wholesalePrice)}/>}</>}<p>Collection is simulated at the {sector.replace("_"," ")} neighborhood hub.</p></section></div></>;
}

export function Checkout({id}: {id:string}) {
  const order=useQuery({queryKey:["order",id],queryFn:()=>api<Order>(`/escrow/orders/${id}`)});
  const beforeDeadline=useBeforeDeadline(order.data?.pool.checkoutDeadline);
  const [method,setMethod]=useState<PaymentMethod>("JAZZCASH");
  const [paid,setPaid]=useState(false);
  const key=useRef<{method:PaymentMethod;id:string}|null>(null);
  const client=useQueryClient();
  const pay=useMutation({mutationFn:()=>{
    if(!key.current||key.current.method!==method) key.current={method,id:crypto.randomUUID()};
    return api<Order>("/escrow/checkout",{method:"POST",body:{orderId:id,method},idempotencyKey:key.current.id});
  },onSuccess:data=>{client.setQueryData(["order",id],data);void client.invalidateQueries({queryKey:["my-pools"]});void client.invalidateQueries({queryKey:["transactions"]});setPaid(true);}});
  if(order.isPending)return <p role="status">Loading checkout…</p>;
  if(order.isError)return <p className="error" role="alert">{errorText(order.error)}</p>;
  const value=order.data;
  const canCheckout=value.status==="PLEDGED"&&value.pool.status==="THRESHOLD_MET"&&beforeDeadline;
  return <><div className="page-head market-head"><div><p className="eyebrow">Simulated payment</p><h1>Checkout</h1></div></div>
    <div className="content-grid"><section className="panel checkout-receipt"><div className="checkout-product"><ProductArt product={value.pool.product} decorative /><div><p className="eyebrow">Order summary · {value.pool.sector}</p><h2>{value.pool.product.name}</h2><p>{value.quantity} × {value.pool.product.unit}</p></div></div><PriceQuote quote={value}/></section>
    <section className="panel stack"><div className="protection"><LockKeyhole size={36}/></div><h2>Authorize mock escrow</h2><p>Escrow status: {statusLabel(value.ledgerState)}.</p>
    {value.pool.checkoutDeadline&&<p>Authorize by {dateLabel(value.pool.checkoutDeadline)}.</p>}
    {canCheckout?<>
      <fieldset className="payment-options"><legend>Payment simulator</legend>{(["JAZZCASH","EASYPAISA"] as const).map(value=><label key={value}><input type="radio" name="method" checked={value===method} onChange={()=>setMethod(value)}/>{value==="JAZZCASH"?"JazzCash simulator":"Easypaisa simulator"}</label>)}</fieldset>
      <button className="button" disabled={pay.isPending} onClick={()=>pay.mutate()}>Authorize {formatPkr(value.totalPayable)}</button>
    </>:<Link className="button" href={`/tracker/${value.pool.id}`}>Track this pool</Link>}
    {paid&&<p role="status" className="success">Simulated payment authorized.</p>}{pay.isError&&<p className="error" role="alert">{errorText(pay.error)}</p>}<p>Byoo records the simulated hold internally. No real funds move.</p></section>
    <JazzCashSandbox key={id} orderId={id} eligible={canCheckout}/></div></>;
}

function Handover({order}: {order:Order}) {
  const [revealed,setRevealed]=useState(false);
  useEffect(()=>{
    const hide=()=>{if(document.visibilityState!=="visible")setRevealed(false);};
    document.addEventListener("visibilitychange",hide);
    return ()=>document.removeEventListener("visibilitychange",hide);
  },[]);
  return <section className="panel stack"><h3>Handover pass</h3><p>{order.pool.hub.address}</p><p>{order.pool.hub.instructions}</p><a className="text-link" href={`https://www.openstreetmap.org/?mlat=${order.pool.hub.lat}&mlon=${order.pool.hub.lng}#map=17/${order.pool.hub.lat}/${order.pool.hub.lng}`} target="_blank" rel="noreferrer"><MapPin size={16}/> View hub directions</a>
  {revealed?<RevealedPass orderId={order.id} hide={()=>setRevealed(false)}/>:<button className="button" type="button" onClick={()=>setRevealed(true)}>Reveal collection code</button>}</section>;
}

function RevealedPass({orderId,hide}: {orderId:string;hide:()=>void}) {
  const code=useQuery({queryKey:["handover",orderId],queryFn:({signal})=>api<{code:string;expiresAt:string|null}>(`/orders/${orderId}/handover`,{signal}),gcTime:0,retry:false,refetchOnWindowFocus:false});
  return <div className="stack">
    {code.isPending?<p role="status">Loading your pass…</p>:code.isError?<><p className="error" role="alert">{errorText(code.error)}</p><button type="button" className="text-link" disabled={code.isFetching} onClick={()=>void code.refetch()}>Try again</button></>:<>
      <p className="code" aria-live="polite">{code.data.code}</p>
      <p>{code.data.expiresAt?`Valid through ${dateLabel(code.data.expiresAt)}.`:"Valid until collection at the hub."}</p>
    </>}
    <button type="button" className="text-link" onClick={hide}>Hide collection code</button>
  </div>;
}

const filters=["All","Active","Awaiting checkout","In progress","Ready for pickup","Completed","Cancelled"] as const;
function orderStage(order:Order): typeof filters[number] {
  if(order.status.includes("CANCELLED")||order.pool.status.includes("CANCELLED"))return "Cancelled";
  if(order.status==="COLLECTED"||order.pool.status==="COMPLETED")return "Completed";
  if(order.status==="READY_FOR_PICKUP")return "Ready for pickup";
  if(order.pool.status==="THRESHOLD_MET"&&order.status==="PLEDGED")return "Awaiting checkout";
  if(order.pool.status==="FORMING")return "Active";
  return "In progress";
}

export function MyPools({ joined }: {joined:boolean}) {
  const [filter,setFilter]=useState<typeof filters[number]>("All");
  const session=useUser();
  const orders=useMyOrders(session.data?.id);
  const filtered=orders.data?.filter(order=>filter==="All"||orderStage(order)===filter);
  return <div className="stack"><div className="heading-row"><h2>My pools</h2><Link className="text-link" href="/discover">Discover more <ArrowRight size={16}/></Link></div>
    {joined&&<p className="success" role="status">Your pledge was added.</p>}
    <div className="actions" aria-label="Filter your pool orders">{filters.map(value=><button className={`button small ${filter===value?"":"secondary"}`} key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value}</button>)}</div>
    {orders.isPending?<p role="status">Loading your pools…</p>:orders.isError?<p className="error" role="alert">{errorText(orders.error)}</p>:!filtered?.length?<p className="empty">No orders in this view.</p>:filtered.map(order=><article key={order.id} id={`order-${order.id}`} className="panel stack">
      <div className="record" style={{padding:0,border:0}}><div><p className="eyebrow">{orderStage(order)}</p><h3>{order.pool.product.name}</h3><p>{order.quantity} pledged · {order.pool.currentQuantity} / {order.pool.targetMoq} collective units</p><p>{statusLabel(order.ledgerState)} · {formatPkr(order.totalPayable)}</p></div>
        <div className="actions"><Link className="button secondary small" href={`/tracker/${order.pool.id}`}>Tracker</Link>{orderStage(order)==="Awaiting checkout"&&<Link className="button small" href={`/checkout/${order.id}`}>Checkout</Link>}{["ESCROW_HELD","READY_FOR_PICKUP","COLLECTED"].includes(order.status)&&order.ledgerState!=="REFUNDED_SIMULATED"&&<Link className="text-link" href={`/dispute/${order.id}`}>Get help</Link>}</div></div>
      {order.status==="READY_FOR_PICKUP"&&<Handover order={order}/>}</article>)}</div>;
}

export function TrackerView({ id }: {id:string}) {
  const tracker=useQuery({queryKey:["tracker",id],queryFn:()=>api<Tracker>(`/pools/${id}/tracker`),refetchInterval:15000});
  usePoolUpdates(id);
  if(tracker.isPending)return <p role="status">Loading tracker…</p>;
  if(tracker.isError)return <p className="error" role="alert">{errorText(tracker.error)}</p>;
  const {pool,events}=tracker.data;
  return <><div className="page-head market-head"><div><p className="eyebrow">Pool tracker · {pool.sector}</p><h1>{pool.product.name}</h1></div><Link className="button secondary" href={`/pool/${id}`}>Pool details</Link></div>
    <div className="content-grid"><section className="panel stack"><div className="collective-panel stack"><p className="eyebrow">{statusLabel(pool.status)}</p><h2>{pool.currentQuantity} of {pool.targetMoq} units</h2><Matrix quantity={pool.currentQuantity} target={pool.targetMoq}/></div><p>Expiration {dateLabel(pool.expiresAt)}</p><p><ShieldCheck size={17} className="inline" aria-hidden="true" /> Fulfillment is simulated.</p></section>
    <section className="panel stack"><h2>Pool timeline</h2>{events.length?<ol className="timeline">{events.map(event=><li key={event.id}><strong>{event.label||statusLabel(event.type)}</strong><time dateTime={event.timestamp}>{dateLabel(event.timestamp)}</time></li>)}</ol>:<p>Pool events will appear as milestones are recorded.</p>}</section></div></>;
}

export function NewDispute({id}: {id:string}) {
  const [category,setCategory]=useState<DisputeCategory>("NON_DELIVERY");
  const [description,setDescription]=useState("");
  const [evidenceUrl,setEvidenceUrl]=useState("");
  const router=useRouter();
  const client=useQueryClient();
  const submit=useMutation({mutationFn:()=>api(`/orders/${id}/dispute`,{method:"POST",body:{category,description,evidenceUrl:evidenceUrl.trim()||undefined}}),onSuccess:()=>{void client.invalidateQueries({queryKey:["disputes"]});router.replace("/disputes");}});
  return <form className="panel form form-panel" onSubmit={e=>{e.preventDefault();submit.mutate();}}><h1>Tell us what happened</h1>
    <label>Issue category<select value={category} onChange={e=>setCategory(e.target.value as DisputeCategory)}><option value="NON_DELIVERY">Non-delivery</option><option value="WRONG_PRODUCT">Wrong product</option><option value="QUANTITY_MISMATCH">Quantity mismatch</option><option value="PAYMENT_ISSUE">Payment issue</option></select></label>
    <label>Description<textarea required rows={4} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
    <label>Evidence URL (optional)<input type="url" placeholder="https://" pattern="https://.+" maxLength={2048} value={evidenceUrl} onChange={e=>setEvidenceUrl(e.target.value)}/></label>
    <button className="button" disabled={!description.trim()||submit.isPending}>Submit dispute</button>{submit.isError&&<p className="error" role="alert">{errorText(submit.error)} {submit.error instanceof ApiError&&submit.error.code==="OPEN_DISPUTE"&&<Link href="/disputes">View your disputes</Link>}</p>}</form>;
}
