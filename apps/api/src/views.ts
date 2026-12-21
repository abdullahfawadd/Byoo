import { estimateOrder } from "@byoo/contracts";
import type { Tx } from "./db.js";
import { Prisma } from "./db.js";
import type { Notification } from "./generated/prisma/client.js";

export const poolInclude={product:{include:{category:true}},location:true,orders:{where:{status:{notIn:["CANCELLED_CHECKOUT_TIMEOUT","CANCELLED_UNPAID"]}},select:{userId:true}}} satisfies Prisma.PoolInclude;
export const orderInclude={payment:true,pool:{include:poolInclude}} satisfies Prisma.OrderInclude;
export const fulfillInclude={pool:{include:{...poolInclude,orders:{include:{payment:true,user:{select:{name:true}}}}}},supplier:true} satisfies Prisma.PurchaseOrderInclude;
export const disputeInclude={order:{select:{poolId:true,user:{select:{id:true,name:true}}}}} satisfies Prisma.DisputeInclude;
type ProductRow=Prisma.ProductGetPayload<{include:{category:true}}>;
type PoolRow=Prisma.PoolGetPayload<{include:typeof poolInclude}>;
type OrderRow=Prisma.OrderGetPayload<{include:typeof orderInclude}>;
type FulfillRow=Prisma.PurchaseOrderGetPayload<{include:typeof fulfillInclude}>;
export const categoryView=(c:{id:string,name:string})=>({...c,slug:c.id});
export const productView=(p:ProductRow)=>({id:p.id,sku:p.sku,name:p.name,description:p.description,category:categoryView(p.category),unit:p.pack,retailPrice:p.retail,wholesalePrice:p.wholesale,targetMoq:p.moq,imageUrl:null});
export function poolForecast(p:PoolRow, now=Date.now()) {
  const at=p.lastEvaluation;
  if(p.status!=="FORMING" || p.expiresAt.getTime()<=now || !at || !p.forecastModel ||
    p.healthScore==null || p.forecastQuantity!==p.quantity || now-at.getTime()>15*60_000) return null;
  return {probability:p.healthScore/100,modelVersion:p.forecastModel,
    fallback:p.forecastModel.startsWith("rules-"), assessedAt:at.toISOString(),
    reasons:p.forecastReasons,early:at.getTime()-p.createdAt.getTime()<6*3600_000};
}
export const poolView=(p:PoolRow,distanceKm?:number)=>({id:p.id,sector:p.sector,product:productView(p.product),hub:{id:p.sector,name:p.location.hub,address:p.location.hub+", Islamabad",sector:p.sector,lat:p.location.lat,lng:p.location.lng,instructions:"Show your four-digit collection pass at the simulated hub desk."},lat:p.lat,lng:p.lng,status:p.status,currentQuantity:p.quantity,targetMoq:p.moq,participants:new Set(p.orders.map(o=>o.userId)).size,radiusKm:p.radiusKm,wholesalePrice:p.wholesale,retailPrice:p.retail,distanceKm:distanceKm??null,healthScore:p.healthScore,forecast:poolForecast(p),createdAt:p.createdAt.toISOString(),expiresAt:p.expiresAt.toISOString(),checkoutDeadline:p.checkoutDeadline?.toISOString()??null,synthetic:true});
export const orderView=(o:OrderRow)=>({id:o.id,pool:poolView(o.pool),quantity:o.quantity,status:o.status,ledgerState:o.escrowState,payment:o.payment && {state:o.payment.state,paidAt:o.payment.paidAt?.toISOString()??null,receipt:o.payment.receipt,transferState:o.payment.transferState,refunded:o.payment.refunded,amount:o.payment.amount},paymentReference:o.payment?.intent??o.mockRef,method:o.method,createdAt:o.createdAt.toISOString(),updatedAt:o.updatedAt.toISOString(),refundedAmount:o.refunded,...estimateOrder(o.quantity,o.retail,o.wholesale)});
export const fetchOrder=async(tx:Tx,id:string)=>orderView(await tx.order.findUniqueOrThrow({where:{id},include:orderInclude}));
export const fetchPool=async(tx:Tx,id:string)=>poolView(await tx.pool.findUniqueOrThrow({where:{id},include:poolInclude}));
export const fulfillView=(p:FulfillRow)=>({id:p.id,pool:poolView(p.pool),supplier:{id:p.supplier.id,name:p.supplier.id},quantity:p.quantity,status:p.pool.status==="COMPLETED"?"SETTLED":p.pool.status==="DELIVERED_AT_HUB"?"AT_HUB":p.vehicle?"DISPATCHED":p.confirmedAt?"CONFIRMED":"CREATED",orders:p.pool.orders.filter(o=>!o.status.startsWith("CANCELLED")).map(o=>({id:o.id,status:o.status,quantity:o.quantity,consumerName:o.user.name,paymentStatus:o.payment?("Stripe test · "+o.payment.state+" · "+o.payment.transferState):o.method?"Historical demo":"Unpaid"})),createdAt:p.createdAt.toISOString()});
export const fetchFulfillment=async(tx:Tx,id:string)=>fulfillView(await tx.purchaseOrder.findUniqueOrThrow({where:{id},include:fulfillInclude}));
export const notificationView=(n:Notification)=>({id:n.id,type:n.type,title:n.title,message:n.body,poolId:n.poolId,readAt:n.readAt?.toISOString()??null,createdAt:n.createdAt.toISOString()});
export const disputeView=(d:Prisma.DisputeGetPayload<{include:typeof disputeInclude}>)=>({id:d.id,orderId:d.orderId,poolId:d.order.poolId,category:d.category,description:d.description,evidenceUrl:d.evidenceUrl,status:d.status,notes:d.notes,resolution:d.outcome,refundAmount:d.refund,createdAt:d.createdAt.toISOString(),resolvedAt:d.resolvedAt?.toISOString()??null,consumer:d.order.user});
