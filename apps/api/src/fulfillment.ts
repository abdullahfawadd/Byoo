import { Router, type Request } from "express";
import { z } from "zod";
import { db,type Tx } from "./db.js";
import { admin,scopeAdmin,mutate,lockPool,audit,milestone,check,Fault } from "./http.js";
import { id,routeId } from "./consumer.js";
import { poolInclude,poolView,fulfillInclude,fulfillView,fetchFulfillment,fetchPool,fetchOrder,disputeView,disputeInclude } from "./views.js";
import { cancelPool,settle,validPass,newPass,refund } from "./ledger.js";

export const ops=Router();
ops.get("/lbi/pools/pending",async(req,res)=>{
  const a=admin(req);
  const pools=await db.pool.findMany({where:{status:"THRESHOLD_MET",...(a.role==="LBI_ADMIN"?{sector:a.sector??""}:{})},include:poolInclude,orderBy:{createdAt:"asc"}});
  res.json(pools.map(p=>poolView(p)));
});
ops.get("/lbi/orders",async(req,res)=>{
  const a=admin(req);
  const rows=await db.purchaseOrder.findMany({where:a.role==="LBI_ADMIN"?{pool:{sector:a.sector??""}}:{},include:fulfillInclude,orderBy:{createdAt:"desc"}});
  res.json(rows.map(fulfillView));
});
ops.post("/lbi/pools/:id/approve",async(req,res)=>{
  const a=admin(req);
  const result=await mutate(req,"approve",async tx=>{
    const p=await lockPool(tx,routeId(req));
    scopeAdmin(a,p.sector);
    check(p.status==="THRESHOLD_MET",409,"INVALID_TRANSITION","This pool is not pending approval.");
    const held=await tx.order.aggregate({where:{poolId:p.id,status:"ESCROW_HELD",escrowState:"HOLD_SIMULATED"},_sum:{quantity:true}});
    const blocked=await tx.stripePayment.count({where:{order:{poolId:p.id,status:"ESCROW_HELD"},state:{not:"paid"}}});
    check(!blocked && held._sum.quantity===p.moq,409,"CHECKOUT_INCOMPLETE","All units require confirmed checkout.");
    const stocks=await tx.$queryRaw<{supplierId:string;score:number}[]>`SELECT st."supplierId", ST_Distance(ST_SetSRID(ST_MakePoint(s.lng,s.lat),4326)::geography,p.center)/1000*1.5+(5-s.rating)*20 AS score FROM "Stock" st JOIN "Supplier" s ON s.id=st."supplierId" CROSS JOIN "Pool" p WHERE p.id=${p.id}::uuid AND st."productId"=p."productId" AND st.available>=p.quantity AND s.active ORDER BY score,s.id LIMIT 1 FOR UPDATE OF st`;
    const best=stocks[0];
    if(!best){await audit(tx,p.id,a.id,"NO_ELIGIBLE_SUPPLIER_FOUND");return null}
    await tx.stock.update({where:{supplierId_productId:{supplierId:best.supplierId,productId:p.productId}},data:{available:{decrement:p.quantity}}});
    const po=await tx.purchaseOrder.create({data:{poolId:p.id,supplierId:best.supplierId,quantity:p.quantity}});
    await audit(tx,p.id,a.id,"SIMULATED_PO_CREATED",{purchaseOrderId:po.id,supplierId:best.supplierId,score:best.score});
    await milestone(tx,p.id,a.id,"LBI_APPROVED");
    return fetchFulfillment(tx,po.id);
  });
  check(result,409,"NO_ELIGIBLE_SUPPLIER","No active simulated supplier has enough stock.");
  res.json(result);
});
ops.post("/lbi/pools/:id/reject",async(req,res)=>{
  const a=admin(req);
  const {reason}=z.object({reason:z.string().trim().min(1).max(1000)}).parse(req.body);
  res.json(await mutate(req,"reject",async tx=>{
    const p=await lockPool(tx,routeId(req));scopeAdmin(a,p.sector);
    check(p.status==="THRESHOLD_MET",409,"INVALID_TRANSITION","Only pools under review can be rejected.");
    await cancelPool(tx,p,"CANCELLED_LBI_REJECTED",a.id);
    await audit(tx,p.id,a.id,"LBI_REJECTION_REASON",{reason});
    return fetchPool(tx,p.id);
  }));
});
ops.post("/lbi/orders/:id/:action",async(req,res)=>{
  const a=admin(req);
  const action=z.enum(["confirm","dispatch"]).parse(req.params.action);
  res.json(await mutate(req,action,async tx=>{
    const po=await tx.purchaseOrder.findUniqueOrThrow({where:{id:routeId(req)}});
    const p=await lockPool(tx,po.poolId);scopeAdmin(a,p.sector);
    check(p.status==="LBI_APPROVED",409,"INVALID_TRANSITION","This action requires an approved pool.");
    if(action==="confirm"){
      check(!po.confirmedAt,409,"ALREADY_CONFIRMED","The purchase order has already been confirmed.");
      await tx.purchaseOrder.update({where:{id:po.id},data:{confirmedAt:new Date()}});
      await audit(tx,p.id,a.id,"SIMULATED_PO_CONFIRMED",{purchaseOrderId:po.id});
    } else {
      check(po.confirmedAt,409,"CONFIRMATION_REQUIRED","Confirm the purchase order before dispatch.");
      await tx.purchaseOrder.update({where:{id:po.id},data:{vehicle:"SYNTH-VEH-01",batch:"SYNTH-BATCH-01"}});
      await milestone(tx,p.id,a.id,"DISPATCHED_SIMULATED");
    }
    return fetchFulfillment(tx,po.id);
  }));
});
ops.post("/lbi/verify-hub-arrival",async(req,res)=>{
  const a=admin(req);
  const b=z.object({fulfillmentId:id,packagingIntact:z.boolean(),sealVerified:z.boolean(),quantityMatches:z.boolean(),inspectedUnits:z.number().int().nonnegative()}).parse(req.body);
  const result=await mutate(req,"arrival",async tx=>{
    const po=await tx.purchaseOrder.findUniqueOrThrow({where:{id:b.fulfillmentId}});
    const p=await lockPool(tx,po.poolId);scopeAdmin(a,p.sector);
    check(p.status==="DISPATCHED_SIMULATED",409,"INVALID_TRANSITION","Inspect only dispatched pools.");
    const data={actorId:a.id,units:b.inspectedUnits,packagingIntact:b.packagingIntact,sealVerified:b.sealVerified,quantityMatches:b.quantityMatches};
    await tx.inspection.upsert({where:{poolId:p.id},create:{poolId:p.id,...data},update:data});
    if(!b.packagingIntact || !b.sealVerified || !b.quantityMatches || b.inspectedUnits!==p.quantity){
      await audit(tx,p.id,a.id,"HUB_CHECKLIST_FAILED",data);
      return null;
    }
    const orders=await tx.order.findMany({where:{poolId:p.id,status:"ESCROW_HELD"}});
    for(const o of orders) await tx.order.update({where:{id:o.id},data:{status:"READY_FOR_PICKUP",...newPass(o.id)}});
    await milestone(tx,p.id,a.id,"DELIVERED_AT_HUB");
    return fetchFulfillment(tx,po.id);
  });
  check(result,409,"HUB_CHECKLIST_FAILED","Inspection failed. Holds remain frozen pending a successful inspection.");
  res.json(result);
});
ops.post(["/lbi/verify-handover","/orders/verify-handover"],async(req,res)=>{
  const a=admin(req);
  const b=z.object({orderId:id,code:z.string().regex(/^\d{4}$/)}).parse(req.body);
  const result=await mutate(req,"handover",async tx=>{
    const o=await tx.order.findUniqueOrThrow({where:{id:b.orderId}});
    const p=await lockPool(tx,o.poolId);scopeAdmin(a,p.sector);
    check(p.status==="DELIVERED_AT_HUB" && o.status==="READY_FOR_PICKUP",409,"PASS_UNAVAILABLE","This order is not ready for handover.");
    const at=new Date();
    check(!o.handoverLockedUntil || o.handoverLockedUntil<=at,429,"HANDOVER_LOCKED","Try again after the 15 minute lockout.");
    if(!validPass(o,b.code)){
      const attempts=(o.handoverLockedUntil?0:o.handoverAttempts)+1;
      const locked=attempts>=3;
      await tx.order.update({where:{id:o.id},data:{handoverAttempts:attempts,handoverLockedUntil:locked?new Date(at.getTime()+900000):null}});
      await audit(tx,p.id,a.id,"HANDOVER_FAILED",{orderId:o.id,attempts});
      return {error:locked?"LOCKED":"INVALID",order:null};
    }
    await tx.order.update({where:{id:o.id},data:{status:"COLLECTED",handoverHash:null,handoverSalt:null,handoverAttempts:0,handoverLockedUntil:null}});
    await audit(tx,p.id,a.id,"COLLECTED",{orderId:o.id});
    await settle(tx,p,a.id);
    return {error:null,order:await fetchOrder(tx,o.id)};
  });
  check(!result.error,result.error==="LOCKED"?429:400,result.error==="LOCKED"?"HANDOVER_LOCKED":"INVALID_HANDOVER","The handover pass could not be verified.");
  res.json(result.order);
});
ops.post("/lbi/settle",async(req,res)=>{
  const a=admin(req);
  const {poolId}=z.object({poolId:id}).parse(req.body);
  res.json(await mutate(req,"settle",async tx=>{
    const p=await lockPool(tx,poolId);scopeAdmin(a,p.sector);
    await settle(tx,p,a.id,true);
    const entries=await tx.ledgerEntry.groupBy({by:["account"],where:{order:{poolId},action:"RELEASED_SIMULATED"},_sum:{amount:true}});
    const sums=Object.fromEntries(entries.map(e=>[e.account,e._sum.amount??0]));
    return {poolId,poolStatus:"COMPLETED",supplier:sums.SUPPLIER??0,lbi:sums.LBI??0,platform:sums.PLATFORM??0,consumerHold:-(sums.CONSUMER_HOLD??0),residual:Object.values(sums).reduce((s,v)=>s+v,0)};
  }));
});
ops.get("/admin/disputes",async(req,res)=>{
  admin(req,true);
  res.json((await db.dispute.findMany({include:disputeInclude,orderBy:{createdAt:"desc"}})).map(disputeView));
});
ops.post("/admin/disputes/:id/:action",async(req,res)=>{
  const a=admin(req,true);
  const action=z.enum(["review","resolve"]).parse(req.params.action);
  const b=z.object({notes:z.string().trim().min(1).max(2000),resolution:z.enum(["NO_REFUND","FULL_REFUND","PARTIAL_REFUND"]).optional(),damagedQuantity:z.number().int().positive().optional()}).parse(req.body);
  res.json(await mutate(req,"dispute-"+action,async tx=>{
    const d=await tx.dispute.findUniqueOrThrow({where:{id:routeId(req)},include:{order:true}});
    const p=await lockPool(tx,d.order.poolId);
    check(d.status!=="RESOLVED",409,"ALREADY_RESOLVED","This dispute has been resolved.");
    let amount=0;
    if(action==="resolve"){
      check(d.status==="UNDER_REVIEW" && b.resolution,409,"REVIEW_REQUIRED","Review the dispute before resolving it.");
      if(b.resolution==="PARTIAL_REFUND") check(b.damagedQuantity && b.damagedQuantity<d.order.quantity,400,"INVALID_QUANTITY","Damaged quantity must be below the order quantity.");
      if(b.resolution!=="NO_REFUND") amount=await refund(tx,d.order,b.resolution==="FULL_REFUND",b.damagedQuantity??0,a.id);
    } else check(d.status==="OPEN",409,"ALREADY_REVIEWING","This dispute is already under review.");
    const outcome=await tx.dispute.update({where:{id:d.id},data:{status:action==="review"?"UNDER_REVIEW":"RESOLVED",notes:b.notes,...(action==="resolve"?{outcome:b.resolution,refund:amount,resolvedAt:new Date()}:{})},include:disputeInclude});
    await audit(tx,p.id,a.id,"DISPUTE_"+outcome.status,{disputeId:d.id,notes:b.notes,resolution:outcome.outcome,refund:amount});
    await tx.notification.create({data:{userId:d.order.userId,poolId:p.id,type:"DISPUTE_UPDATE",title:"Dispute update",body:"Your dispute is "+outcome.status.toLowerCase().replaceAll("_"," ")+"."}});
    if(action==="resolve") await settle(tx,p,a.id);
    return disputeView(outcome);
  }));
});
