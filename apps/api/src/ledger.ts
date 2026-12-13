import { randomUUID, randomBytes, timingSafeEqual } from "node:crypto";
import type { Order, Pool } from "./generated/prisma/client.js";
import type { Tx } from "./db.js";
import { audit, check, milestone } from "./http.js";
import { hmac } from "./auth.js";

export const FEE=4000;
export const total=(o:Order)=>o.quantity*o.wholesale+o.fee;
export const subtotalSplit=(value:number)=>{
  const lbi=Math.round(value*3/100);
  return {supplier:value-lbi,lbi};
};
export async function post(tx:Tx,order:Order,action:string,amounts:Record<string,number>,actorId:string|null) {
  check(Object.values(amounts).every(Number.isSafeInteger) && Object.values(amounts).reduce((s,a)=>s+a,0)===0,500,"UNBALANCED_LEDGER","The ledger entry could not be balanced.");
  const groupId=randomUUID();
  await tx.ledgerEntry.createMany({data:Object.entries(amounts).map(([account,amount])=>({account,amount,groupId,action,orderId:order.id}))});
  await audit(tx,order.poolId,actorId,action,{orderId:order.id,groupId,amounts});
}
export async function refund(tx:Tx,order:Order,full:boolean,damaged:number,actorId:string|null) {
  check(["HOLD_SIMULATED","RELEASED_SIMULATED"].includes(order.escrowState),409,"REFUND_UNAVAILABLE","The order has no refundable balance.");
  const amount=full?total(order)-order.refunded:damaged*order.wholesale;
  check(amount>0 && amount<=total(order)-order.refunded && (full || amount+order.refunded<=order.quantity*order.wholesale),409,"REFUND_EXCEEDS_BALANCE","Refund exceeds the remaining amount.");
  // Commit the refund obligation with the dispute. Only provider reconciliation posts it.
  if(order.method==="STRIPE"){
    const payment=await tx.stripePayment.findUniqueOrThrow({where:{orderId:order.id}});
    check(payment.refundTarget===payment.refunded && payment.refunded===order.refunded && payment.transferState!=="pending",409,"RECONCILE_FIRST","Reconcile the previous operation first.");
    await tx.stripePayment.update({where:{orderId:order.id},data:{refundTarget:order.refunded+amount,state:"refund_pending"}});
    await audit(tx,order.poolId,actorId,"STRIPE_REFUND_REQUESTED",{orderId:order.id,amount});
    return amount;
  }
  return postRefund(tx,order,amount,actorId);
}
export async function postRefund(tx:Tx,order:Order,amount:number,actorId:string|null) {
  const full=amount+order.refunded===total(order);
  if(order.escrowState==="HOLD_SIMULATED") {
    await post(tx,order,"REFUND_SIMULATED",{CONSUMER_HOLD:-amount,CONSUMER:amount},actorId);
  } else {
    // Reverse the exact difference between old and new credits, including the rounding remainder.
    const old=subtotalSplit(order.quantity*order.wholesale-order.refunded);
    const next=subtotalSplit(full?0:order.quantity*order.wholesale-order.refunded-amount);
    await post(tx,order,"REFUND_SIMULATED",{SUPPLIER:next.supplier-old.supplier,LBI:next.lbi-old.lbi,PLATFORM:full?-order.fee:0,CONSUMER:amount},actorId);
  }
  await tx.order.update({where:{id:order.id},data:{refunded:{increment:amount},...(full?{escrowState:"REFUNDED_SIMULATED"}:{})}});
  return amount;
}
export async function cancelPool(tx:Tx,pool:Pool,status:string,actorId:string|null) {
  const orders=await tx.order.findMany({where:{poolId:pool.id,status:{not:"CANCELLED_CHECKOUT_TIMEOUT"}}});
  for(const o of orders){
    if(o.escrowState==="HOLD_SIMULATED") await refund(tx,o,true,0,actorId);
    await tx.order.update({where:{id:o.id},data:{status:"CANCELLED_UNPAID",...(o.escrowState==="PENDING_CHECKOUT"?{escrowState:"CANCELLED_UNPAID"}:{})}});
  }
  await milestone(tx,pool.id,actorId,status);
}
export async function settle(tx:Tx,pool:Pool,actorId:string,strict=false) {
  if(pool.status==="COMPLETED") return true;
  const orders=await tx.order.findMany({where:{poolId:pool.id,status:{notIn:["CANCELLED_CHECKOUT_TIMEOUT","CANCELLED_UNPAID"]}}});
  const disputes=await tx.dispute.count({where:{order:{poolId:pool.id},status:{in:["OPEN","UNDER_REVIEW"]}}});
  const inspected=await tx.inspection.findUnique({where:{poolId:pool.id}});
  const blocked=await tx.stripePayment.count({where:{order:{poolId:pool.id},paidAt:{not:null},state:{notIn:["paid","partial_refund","refunded"]}}});
  const eligible=!blocked && pool.status==="DELIVERED_AT_HUB" && inspected?.packagingIntact && inspected.sealVerified && inspected.quantityMatches && orders.length>0 && orders.every(o=>o.status==="COLLECTED" || o.escrowState==="REFUNDED_SIMULATED") && !disputes;
  if(strict) check(eligible,409,"AWAITING_HANDOVER_COLLECTION_OR_OPEN_DISPUTE","Settlement requires a passed inspection, all handovers and resolved disputes.");
  if(!eligible) return false;
  for(const order of orders.filter(o=>o.escrowState==="HOLD_SIMULATED")) {
    const amount=order.quantity*order.wholesale-order.refunded;
    const {supplier,lbi}=subtotalSplit(amount);
    await post(tx,order,"RELEASED_SIMULATED",{CONSUMER_HOLD:-(amount+order.fee),SUPPLIER:supplier,LBI:lbi,PLATFORM:order.fee},actorId);
    await tx.order.update({where:{id:order.id},data:{escrowState:"RELEASED_SIMULATED"}});
  }
  await milestone(tx,pool.id,actorId,"COMPLETED");
  return true;
}
export const codeFor=(orderId:string,salt:string)=>String(parseInt(hmac("handover-code:"+orderId+":"+salt).slice(0,10),16)%10000).padStart(4,"0");
export function newPass(orderId:string) {
  const handoverSalt=randomBytes(20).toString("base64url");
  return {handoverSalt,handoverHash:hmac("verify:"+handoverSalt+":"+codeFor(orderId,handoverSalt))};
}
export function validPass(order:Order,code:string) {
  return !!order.handoverHash && !!order.handoverSalt && timingSafeEqual(Buffer.from(order.handoverHash),Buffer.from(hmac("verify:"+order.handoverSalt+":"+code)));
}
