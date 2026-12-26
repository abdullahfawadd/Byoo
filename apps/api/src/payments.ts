import Stripe from "stripe";
import { enqueueStripe, type StripeDelivery } from "./stripe-queue.js";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { db } from "./db.js";
import { actor, admin, audit, check, Fault, lockPool } from "./http.js";
import { post, postRefund, subtotalSplit, total } from "./ledger.js";

export const payments=Router();
const unavailable="Stripe sandbox is unavailable. No live payments are accepted.";
export function sandbox() {
  const key=process.env.STRIPE_TEST_KEY;
  check(key && /^(sk|rk)_test_/.test(key) && process.env.STRIPE_TEST_WEBHOOK_SECRET?.startsWith("whsec_"),
    503,"STRIPE_UNAVAILABLE",unavailable);
  return new Stripe(key,{timeout:7000,maxNetworkRetries:1});
}
// All domain amounts are paisa. Only the Stripe wire amount uses balance minor units.
// Round the remaining entitlement once so successive refunds telescope to zero.
export function balanceShare(paisa:number,grossPaisa:number,grossMinor:number){
  check([paisa,grossPaisa,grossMinor].every(Number.isSafeInteger) && grossPaisa>0 &&
    grossMinor>0 && paisa>=0 && paisa<=grossPaisa,409,"INVALID_SHARE","Review the charge allocation.");
  return Number((BigInt(paisa)*BigInt(grossMinor)+BigInt(grossPaisa)/2n)/BigInt(grossPaisa));
}

export async function settlementBasis(stripe:Stripe,chargeId:string,grossPaisa:number){
  const charge=await stripe.charges.retrieve(chargeId,{expand:["balance_transaction"]});
  const balance=charge.balance_transaction;
  check(!charge.livemode && charge.paid && charge.captured && !charge.disputed && charge.id===chargeId &&
    charge.currency==="pkr" && charge.amount===grossPaisa && balance && typeof balance==="object" &&
    balance.source===chargeId && ["usd","pkr"].includes(balance.currency) &&
    (balance.currency!=="pkr" || balance.amount===grossPaisa),
    409,"SETTLEMENT_PENDING","Check the Stripe test balance transaction before releasing funds.");
  return {currency:balance.currency,balanceId:balance.id,grossMinor:balance.amount,
    refunded:charge.amount_refunded,share:(paisa:number)=>balanceShare(paisa,grossPaisa,balance.amount)};
}

const orderInput=z.strictObject({orderId:z.uuid()});
payments.post("/payments/intent",async(req,res)=>{
  const user=actor(req).user;
  check(user.role==="CONSUMER",403,"CONSUMER_ONLY","Checkout requires a consumer account.");
  const {orderId}=orderInput.parse(req.body);
  check(req.header("Idempotency-Key"),400,"KEY_REQUIRED","Supply an idempotency key.");
  const stripe=sandbox();
  const publishableKey=process.env.STRIPE_TEST_PUBLIC_KEY;
  check(publishableKey?.startsWith("pk_test_") && process.env.STRIPE_TEST_PKR_ENABLED==="true",503,"STRIPE_UNAVAILABLE",unavailable);
  const order=await db.order.findFirstOrThrow({where:{id:orderId,userId:user.id}});
  const payment=await db.$transaction(async tx=>{
    const pool=await lockPool(tx,order.poolId);
    const current=await tx.order.findUniqueOrThrow({where:{id:orderId}});
    check(current.status==="PLEDGED" && current.escrowState==="PENDING_CHECKOUT" && pool.status==="THRESHOLD_MET" &&
      pool.expiresAt>new Date() && pool.checkoutDeadline && pool.checkoutDeadline>new Date(),409,"CHECKOUT_WINDOW_CLOSED","Checkout is closed.");
    return tx.stripePayment.upsert({where:{orderId},create:{orderId,amount:total(current)},update:{}});
  });
  // An order has exactly one intent across devices and client retries. Never cache the secret in Replay.
  const intent=payment.intent?await stripe.paymentIntents.retrieve(payment.intent):
    await stripe.paymentIntents.create({amount:payment.amount,currency:"pkr",metadata:{orderId},
      automatic_payment_methods:{enabled:true,allow_redirects:"never"},transfer_group:order.poolId},
      {idempotencyKey:"byoo-intent-"+orderId});
  check(!intent.livemode && intent.amount===payment.amount && intent.currency==="pkr" &&
    intent.metadata.orderId===orderId && ["requires_payment_method","requires_confirmation","requires_action"].includes(intent.status),
    409,"PAYMENT_IN_PROGRESS","Refresh your order to check payment status.");
  await db.stripePayment.update({where:{orderId,OR:[{intent:null},{intent:intent.id}]},data:{intent:intent.id}});
  res.json({clientSecret:intent.client_secret,publishableKey});
});

type Delivery={id:string;kind:string;objectId:string};
export function paymentState(intent:Stripe.PaymentIntent,charge:Stripe.Charge|null){
  if(intent.status!=="succeeded")return intent.last_payment_error?"failed":intent.status;
  if(!charge || !charge.paid || !charge.captured)return "reconcile";
  if(charge.disputed)return "disputed";
  if(charge.amount_refunded===intent.amount)return "refunded";
  return charge.amount_refunded?"partial_refund":"paid";
}
export async function reconcile(stripe:Stripe,intentId:string,event?:Delivery) {
  const payment=await db.stripePayment.findUnique({where:{intent:intentId},include:{order:true}});
  if(!payment)return;
  const {orderId,order}=payment;
  return db.$transaction(async tx=>{
    const pool=await lockPool(tx,order.poolId);
    if(event){
      const inserted=await tx.stripeEvent.createMany({data:[{...event,orderId}],skipDuplicates:true});
      if(!inserted.count)return;
    }
    const row=await tx.stripePayment.findUniqueOrThrow({where:{orderId}});
    const current=await tx.order.findUniqueOrThrow({where:{id:orderId}});
    // Read under the pool lock so stale deliveries cannot overwrite a newer snapshot.
    const pi=await stripe.paymentIntents.retrieve(intentId,{expand:["latest_charge"]});
    check(!pi.livemode && pi.metadata.orderId===orderId && pi.currency==="pkr" && pi.amount===total(current)
      && pi.amount===row.amount,409,"STRIPE_MISMATCH","Payment needs reconciliation.");
    const charge=typeof pi.latest_charge==="object"?pi.latest_charge:null;
    let state=paymentState(pi,charge);
    if(pi.status!=="succeeded" || !charge || pi.amount_received!==row.amount || !charge.paid || !charge.captured){
      if(!row.paidAt)await tx.stripePayment.update({where:{orderId},data:{state:pi.status==="succeeded"?"reconcile":state}});
      return;
    }
    let refundTarget=row.refundTarget;
    if(!row.paidAt){
      const timely=pool.expiresAt>new Date() && current.status==="PLEDGED" && pool.status==="THRESHOLD_MET" && pool.checkoutDeadline && pool.checkoutDeadline>new Date();
      await post(tx,current,"STRIPE_TEST_CAPTURE",{CONSUMER:-row.amount,CONSUMER_HOLD:row.amount},null);
      await tx.order.update({where:{id:orderId},data:{method:"STRIPE",escrowState:"HOLD_SIMULATED",...(timely?{status:"ESCROW_HELD"}:{})}});
      if(!timely)refundTarget=row.amount;
    }
    const refunded=charge.amount_refunded;
    check(charge.currency==="pkr" && charge.amount===row.amount && !charge.livemode && charge.payment_intent===pi.id,
      409,"CHARGE_MISMATCH","Review provider charge.");
    check(refunded>=row.refunded && refunded<=row.amount,409,"REFUND_MISMATCH","Review provider refunds.");
    if(refunded>row.refunded){
      check(refunded===row.amount || refunded<=order.quantity*order.wholesale,409,"REFUND_MISMATCH","Review the fee allocation.");
      const updated=await tx.order.findUniqueOrThrow({where:{id:orderId}});
      await postRefund(tx,updated,refunded-row.refunded,null);
    }
    if(refundTarget>refunded && !charge.disputed)state="refund_pending";
    const transfer=row.transfer?await stripe.transfers.retrieve(row.transfer):null;
    await tx.stripePayment.update({where:{orderId},data:{state,charge:charge.id,receipt:charge.receipt_url,
      paidAt:row.paidAt??new Date(charge.created*1000),refunded,refundTarget:Math.max(refundTarget,refunded),
      ...(transfer?{transferState:transfer.reversed?"reversed":transfer.amount_reversed?"partially_reversed":"transferred"}:{})}});
    await audit(tx,order.poolId,null,"STRIPE_RECONCILED",{orderId,state,refunded});
  },{timeout:45000});
}

export function stripeWebhook(enqueue:typeof enqueueStripe):RequestHandler {
  return async(req,res)=>{
    const stripe=sandbox();
    let event:Stripe.Event;
    try{event=stripe.webhooks.constructEvent(req.body,req.header("stripe-signature")??"",process.env.STRIPE_TEST_WEBHOOK_SECRET!);}
    catch{throw new Fault(400,"INVALID_SIGNATURE","Invalid Stripe signature.");}
    check(!event.livemode,400,"LIVE_DISABLED","Only sandbox events are accepted.");
    const obj=event.data.object as {id:string;payment_intent?:string;charge?:string;source_transaction?:string};
    const intent=event.type.startsWith("payment_intent.")?obj.id:obj.payment_intent;
    const charge=obj.charge??obj.source_transaction;
    const probe=Boolean(process.env.STRIPE_TEST_PROBE_ID && event.type.startsWith("payment_intent.") &&
      "metadata" in obj && (obj.metadata as Record<string,string>|null)?.byoo_check===process.env.STRIPE_TEST_PROBE_ID);
    if(intent || charge){
      try{await enqueue({id:event.id,kind:event.type,objectId:obj.id,intent,charge,probe});}
      catch{throw new Fault(503,"STRIPE_QUEUE_UNAVAILABLE","Retry this delivery.");}
    }
    res.sendStatus(200);
  };
}
export const webhook=stripeWebhook(enqueueStripe);

export async function processStripeDelivery({id,kind,objectId,intent,charge,probe}:StripeDelivery){
  if(!intent && charge)intent=(await db.stripePayment.findUnique({where:{charge}}))?.intent??undefined;
  if(probe)await db.stripeEvent.createMany({data:[{id,kind,objectId}],skipDuplicates:true});
  if(intent)await reconcile(sandbox(),intent,{id,kind,objectId});
}

payments.post("/admin/payments/:action",async(req,res)=>{
  const user=admin(req,true);
  const {orderId}=orderInput.parse(req.body);
  const action=z.enum(["reconcile","refund","transfer"]).parse(req.params.action);
  const stripe=sandbox();
  const initial=await db.stripePayment.findUniqueOrThrow({where:{orderId},include:{order:true}});
  check(initial.intent,409,"NO_INTENT","No payment intent.");
  await reconcile(stripe,initial.intent);
  if(action!=="reconcile")await submit(stripe,orderId,initial.order.poolId,action,user.id);
  if(action==="refund")await reconcile(stripe,initial.intent);
  res.json({orderId,action});
});

async function submit(stripe:Stripe,orderId:string,poolId:string,action:"refund"|"transfer",actorId:string|null){
  await db.$transaction(async tx=>{
    const pool=await lockPool(tx,poolId);
    const p=await tx.stripePayment.findUniqueOrThrow({where:{orderId},include:{order:true}});
    check(p.charge && p.paidAt && p.state!=="disputed",409,"BLOCKED","Check charge and dispute status.");
    if(action==="refund"){
      const amount=p.refundTarget-p.refunded;
      check(amount>0 && p.state==="refund_pending",409,"NO_REFUND","No outstanding refund approval.");
      if(p.transfer){
        const after=p.refundTarget===p.amount?0:p.order.quantity*p.order.wholesale-p.refundTarget;
        const transfer=await stripe.transfers.retrieve(p.transfer);
        const basis=await settlementBasis(stripe,p.charge,p.amount);
        check(basis.refunded===p.refunded && !transfer.livemode && transfer.source_transaction===p.charge && transfer.destination===p.destination &&
          transfer.currency===basis.currency && transfer.metadata.orderId===orderId,409,"TRANSFER_MISMATCH","Check supplier transfer.");
        const reverse=transfer.amount-transfer.amount_reversed-basis.share(subtotalSplit(after).supplier);
        if(reverse>0)await stripe.transfers.createReversal(p.transfer,{amount:reverse},{idempotencyKey:"reverse-"+orderId+"-"+p.refundTarget});
      }
      const refund=await stripe.refunds.create({charge:p.charge,amount},{idempotencyKey:"refund-"+orderId+"-"+p.refundTarget});
      await audit(tx,pool.id,actorId,"STRIPE_REFUND_SUBMITTED",{orderId,refund:refund.id,amount});
      return;
    }
    const po=await tx.purchaseOrder.findUniqueOrThrow({where:{poolId:pool.id},include:{supplier:true}});
    const destination=po.supplier.stripeAccount;
    const pending=await tx.dispute.count({where:{order:{poolId:pool.id},status:{in:["OPEN","UNDER_REVIEW"]}}});
    const blocked=await tx.stripePayment.count({where:{order:{poolId:pool.id},paidAt:{not:null},state:{notIn:["paid","partial_refund","refunded"]}}});
    check(destination && !pending && !blocked && !p.transfer && pool.status==="COMPLETED" && p.order.status==="COLLECTED"
      && p.order.escrowState==="RELEASED_SIMULATED" && ["paid","partial_refund"].includes(p.state),
      409,"RELEASE_BLOCKED","Verify supplier, inspection, collection, refunds and disputes.");
    const account=await stripe.accounts.retrieve(destination);
    check(account.capabilities?.transfers==="active" && (!account.metadata?.byoo_fixture || account.metadata.byoo_fixture===po.supplier.id),409,"TRANSFER_DISABLED","Supplier transfers unavailable.");
    const amount=subtotalSplit(p.order.quantity*p.order.wholesale-p.refunded).supplier;
    check(amount>0,409,"NO_BALANCE","There is no supplier balance.");
    const basis=await settlementBasis(stripe,p.charge,p.amount);
    const minor=basis.share(amount);
    check(minor>0 && basis.refunded===p.refunded,409,"REVIEW_BALANCE","Reconcile the test charge before transfer.");
    // A prior response may have been lost after Stripe committed the transfer.
    // Check the provider even after its idempotency retention window.
    const prior=await stripe.transfers.list({transfer_group:pool.id,limit:100});
    check(!prior.has_more,409,"REVIEW_TRANSFERS","Reconcile the complete provider transfer list before release.");
    const existing=prior.data.find(t=>t.source_transaction===p.charge);
    check(!existing || (existing.destination===destination && existing.amount===minor && existing.currency===basis.currency &&
      existing.metadata.orderId===orderId && !existing.amount_reversed),409,"TRANSFER_MISMATCH","Review the existing transfer.");
    const t=existing??await stripe.transfers.create({amount:minor,currency:basis.currency,destination,source_transaction:p.charge,transfer_group:pool.id,
      metadata:{orderId,supplierPaisa:String(amount),balanceId:basis.balanceId}},{idempotencyKey:"supplier-"+orderId});
    await tx.stripePayment.update({where:{orderId},data:{destination,transfer:t.id,transferState:"transferred"}});
    await audit(tx,pool.id,actorId,"STRIPE_TRANSFER",{orderId,transfer:t.id,amount,providerMinor:minor,providerCurrency:basis.currency,balanceId:basis.balanceId});
  },{timeout:60000});
}

// Only previously approved obligations may be submitted by the scheduler.
// The pool lock, provider idempotency keys and fresh reads also cover concurrent admin retries.
export async function recoverPayment(stripe:Stripe,intent:string){
  await reconcile(stripe,intent);
  const p=await db.stripePayment.findUnique({where:{intent},include:{order:true}});
  if(p?.state!=="refund_pending" || p.refundTarget<=p.refunded)return;
  await submit(stripe,p.orderId,p.order.poolId,"refund",null);
  await reconcile(stripe,intent);
}

export async function recoverPayments(){
  if(process.env.STRIPE_TEST_PKR_ENABLED!=="true")return;
  const stripe=sandbox();
  const pending=await db.stripePayment.findMany({
    where:{intent:{not:null},state:{notIn:["paid","partial_refund","refunded","canceled"]}},
    orderBy:[{checkedAt:{sort:"asc",nulls:"first"}},{createdAt:"asc"}],take:12
  });
  for(const row of pending){
    await db.stripePayment.update({where:{orderId:row.orderId},data:{checkedAt:new Date()}});
    try{await recoverPayment(stripe,row.intent!);}
    catch{console.warn("Stripe test payment needs review",row.orderId);}
  }
}
