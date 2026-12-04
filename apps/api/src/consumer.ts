import { Router, type Request } from "express";
import { z } from "zod";
import { db,hours,Prisma,type Tx } from "./db.js";
import { actor,check,lockPool,audit,mutate,milestone,scopeAdmin } from "./http.js";
import { poolView,poolInclude,orderView,orderInclude,categoryView,productView,fetchOrder,fetchPool,notificationView,disputeView,disputeInclude } from "./views.js";
import { hold,codeFor } from "./ledger.js";
import { features,predict,nearbyCompetitors } from "./ai.js";
import type { Pool,Sector,User } from "./generated/prisma/client.js";

export const consumer=Router();
export const id=z.string().uuid();
const lat=z.coerce.number().min(-90).max(90),lng=z.coerce.number().min(-180).max(180);
const qty=z.number().int().positive().max(100000);
export const routeId=(req:Request)=>id.parse(req.params.id);
const coords=(v:{lat?:number;lng?:number})=>check((v.lat===undefined)===(v.lng===undefined),400,"INVALID_COORDINATES","Provide latitude and longitude together.");
async function inside(tx:Tx,pool:Pool,user:User,coord:{lat?:number;lng?:number}) {
  coords(coord);
  const home=coord.lat===undefined && user.sector?await tx.sector.findUnique({where:{id:user.sector}}):null;
  const y=coord.lat??home?.lat,x=coord.lng??home?.lng;
  check(y!==undefined && x!==undefined,400,"LOCATION_REQUIRED","Set a home sector or share your location.");
  const [r]=await tx.$queryRaw<{inside:boolean}[]>`SELECT ST_DWithin(center,ST_SetSRID(ST_MakePoint(${x},${y}),4326)::geography,"radiusKm"*1000,true) AS inside FROM "Pool" WHERE id=${pool.id}::uuid`;
  check(r?.inside,403,"OUT_OF_RADIUS","This pool is outside your joining radius.");
}
async function pledge(tx:Tx,pool:Pool,user:User,quantity:number) {
  const at=new Date();
  check(pool.status==="FORMING" && at<pool.expiresAt,409,"POOL_CLOSED","This pool is closed for pledges.");
  const existing = await tx.order.findFirst({
    where: { poolId: pool.id, userId: user.id, status: { notIn: ["CANCELLED_CHECKOUT_TIMEOUT", "CANCELLED_UNPAID"] } },
    select: { id: true },
  });
  check(!existing,409,"DUPLICATE_JOIN","You already have an active pledge in this pool.");
  check(quantity<=pool.moq-pool.quantity,409,"INSUFFICIENT_CAPACITY","The selected quantity exceeds the remaining MOQ.");
  const order=await tx.order.create({data:{poolId:pool.id,userId:user.id,quantity,wholesale:pool.wholesale,retail:pool.retail}});
  const full=quantity+pool.quantity===pool.moq;
  await tx.pool.update({where:{id:pool.id},data:{quantity:{increment:quantity},lastJoinAt:at,...(full?{checkoutDeadline:new Date(Math.min(pool.expiresAt.getTime(),at.getTime()+hours(6)))}:{})}});
  await audit(tx,pool.id,user.id,"ORDER_PLEDGED",{orderId:order.id,quantity});
  if(full) await milestone(tx,pool.id,user.id,"THRESHOLD_MET");
  return order;
}
consumer.get("/catalog/categories",async(_req,res)=>res.json((await db.category.findMany({orderBy:{name:"asc"}})).map(categoryView)));
consumer.get("/catalog/products",async(req,res)=>{
  const query=z.object({q:z.string().max(100).optional(),category:z.string().max(64).optional()}).parse(req.query);
  const rows=await db.product.findMany({where:{...(query.category&&query.category!=="all"?{categoryId:query.category}:{}),...(query.q?{OR:[{name:{contains:query.q,mode:"insensitive"}},{sku:{contains:query.q,mode:"insensitive"}}]}:{})},include:{category:true},orderBy:{name:"asc"}});
  res.json(rows.map(productView));
});
consumer.get("/catalog/products/:id",async(req,res)=>res.json(productView(await db.product.findUniqueOrThrow({where:{id:String(req.params.id)},include:{category:true}}))));
consumer.get("/catalog/sectors",async(_req,res)=>res.json(await db.sector.findMany()));
consumer.get(["/pools/nearby","/pools/search"],async(req,res)=>{
  const filter=z.object({sector:z.string().max(16).optional(),lat:lat.optional(),lng:lng.optional(),radiusKm:z.coerce.number().min(.5).max(10).default(2.5),q:z.string().max(100).default(""),category:z.string().max(64).optional(),minPrice:z.coerce.number().nonnegative().default(0),maxPrice:z.coerce.number().nonnegative().default(2147483647)}).parse(req.query);
  coords(filter);
  const sector=await db.sector.findUnique({where:{id:filter.sector??req.actor?.user.sector??"G-9"}});
  check(sector,400,"INVALID_SECTOR","Select a supported Islamabad sector.");
  const y=filter.lat??sector.lat,x=filter.lng??sector.lng;
  const point=Prisma.sql`ST_SetSRID(ST_MakePoint(${x},${y}),4326)::geography`;
  const hits=await db.$queryRaw<{id:string;km:number}[]>`SELECT p.id,ST_Distance(p.center,${point},true)/1000 AS km FROM "Pool" p JOIN "Product" s ON s.id=p."productId" WHERE p.status='FORMING' AND p."expiresAt">now() AND ST_DWithin(p.center,${point},${filter.radiusKm*1000},true) AND (s.name ILIKE ${"%"+filter.q+"%"} OR s.sku ILIKE ${"%"+filter.q+"%"}) AND p.wholesale BETWEEN ${filter.minPrice} AND ${filter.maxPrice} ${filter.category&&filter.category.toLowerCase()!=="all"?Prisma.sql`AND s."categoryId"=${filter.category}`:Prisma.empty} ORDER BY km,p.id`;
  const rows=await db.pool.findMany({where:{id:{in:hits.map(r=>r.id)}},include:poolInclude});
  const byId=new Map(rows.map(r=>[r.id,r]));
  res.json(hits.flatMap(({id,km})=>byId.has(id)?[poolView(byId.get(id)!,km)]:[]));
});
consumer.post("/pools/seed",async(req,res)=>{
  const a=actor(req).user;
  const b=z.object({productId:z.string().max(80),sector:z.string().max(16),quantity:qty,durationHours:z.number().int().min(48).max(72),lat:lat.optional(),lng:lng.optional()}).parse(req.body);
  coords(b);
  const [product,sector]=await Promise.all([db.product.findUnique({where:{id:b.productId}}),db.sector.findUnique({where:{id:b.sector}})]);
  check(product && sector,400,"INVALID_CATALOG","Select a valid product and sector.");
  if(a.role==="LBI_ADMIN") scopeAdmin(a,b.sector);
  const at=new Date(),expiresAt=new Date(at.getTime()+hours(b.durationHours));
  const skeleton={id:"",productId:product.id,sector:b.sector,quantity:b.quantity,moq:product.moq,wholesale:product.wholesale,retail:product.retail,radiusKm:2.5,createdAt:at,expiresAt,expansions:0} as Pool;
  const competitors=await nearbyCompetitors(product.id,sector.lat,sector.lng);
  const prediction=await predict(features(skeleton,sector,product,1,b.quantity,competitors));
  const result=await mutate(req,"seed",async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${b.sector+"/"+b.productId},0))`;
    const old=await tx.pool.findFirst({where:{sector:b.sector,productId:b.productId,OR:[{status:"FORMING"},{status:"THRESHOLD_MET",orders:{some:{status:"PLEDGED"}}}]}});
    check(!old,409,"POOL_EXISTS","A forming pool already offers this product in the sector.");
    if(a.role==="LBI_ADMIN") check(await tx.pool.count({where:{creatorId:a.id,status:{in:["FORMING","THRESHOLD_MET","LBI_APPROVED","DISPATCHED_SIMULATED","DELIVERED_AT_HUB"]}}})<3,409,"LBI_LIMIT","An LBI may manage three unfinished seeded pools.");
    const p=await tx.pool.create({data:{productId:product.id,sector:b.sector,creatorId:a.id,moq:product.moq,wholesale:product.wholesale,retail:product.retail,lat:sector.lat,lng:sector.lng,createdAt:at,expiresAt,healthScore:prediction.healthScore}});
    await inside(tx,p,a,b);
    await audit(tx,p.id,a.id,"FORMING");
    await audit(tx,p.id,a.id,"AI_PREDICTION",{probability:prediction.probability,modelVersion:prediction.modelVersion,fallback:prediction.fallback});
    await pledge(tx,p,a,b.quantity);
    return fetchPool(tx,p.id);
  });
  res.status(201).json(result);
});
consumer.post("/pools/join",async(req,res)=>{
  const a=actor(req).user;
  check(a.role==="CONSUMER",403,"FORBIDDEN","A consumer profile is required for pledges.");
  const b=z.object({poolId:id,quantity:qty,lat:lat.optional(),lng:lng.optional()}).parse(req.body);
  const result=await mutate(req,"join",async tx=>{
    const p=await lockPool(tx,b.poolId);
    await inside(tx,p,a,b);
    return fetchOrder(tx,(await pledge(tx,p,a,b.quantity)).id);
  });
  res.status(201).json(result);
});
consumer.get(["/pools/mine","/orders/my-history","/escrow/transactions"],async(req,res)=>{
  const a=actor(req).user;
  const orders=await db.order.findMany({where:{userId:a.id},include:orderInclude,orderBy:{createdAt:"desc"}});
  const status=typeof req.query.status==="string"?req.query.status.toUpperCase():"ALL";
  res.json(orders.filter(o=>status==="ALL" || (status==="COMPLETED"?o.pool.status==="COMPLETED":status==="CANCELLED"?o.status.startsWith("CANCELLED"):o.pool.status!=="COMPLETED"&&!o.status.startsWith("CANCELLED"))).map(orderView));
});
consumer.get("/pools/:id",async(req,res)=>res.json(await fetchPool(db,routeId(req))));
consumer.get("/pools/:id/participants",async(req,res)=>res.json({count:(await fetchPool(db,routeId(req))).participants}));
consumer.get("/pools/:id/tracker",async(req,res)=>{
  const pool=await fetchPool(db,routeId(req));
  const timeline=["FORMING","THRESHOLD_MET","LBI_APPROVED","DISPATCHED_SIMULATED","DELIVERED_AT_HUB","COMPLETED","CANCELLED_EXPIRED","CANCELLED_MAX_RADIUS_UNVIABLE","CANCELLED_LBI_REJECTED","RADIUS_EXPANDED"];
  const events=await db.audit.findMany({where:{poolId:pool.id,type:{in:timeline}},orderBy:{createdAt:"asc"}});
  res.json({pool,events:events.map(e=>({id:e.id,type:e.type,label:e.type.toLowerCase().replaceAll("_"," "),timestamp:e.createdAt.toISOString()}))});
});
consumer.post("/escrow/checkout",async(req,res)=>{
  const a=actor(req).user;
  const b=z.object({orderId:id,method:z.enum(["JAZZCASH","EASYPAISA"])}).parse(req.body);
  res.json(await mutate(req,"checkout",async tx=>{
    const order=await tx.order.findFirstOrThrow({where:{id:b.orderId,userId:a.id}});
    const pool=await lockPool(tx,order.poolId);
    check(pool.status==="THRESHOLD_MET" && pool.checkoutDeadline && pool.checkoutDeadline>new Date(),409,"CHECKOUT_WINDOW_CLOSED","Checkout is available after MOQ and before its deadline.");
    await hold(tx,order,b.method,a.id);
    return fetchOrder(tx,order.id);
  }));
});
consumer.get(["/escrow/orders/:id","/orders/:id"],async(req,res)=>res.json(orderView(await db.order.findFirstOrThrow({where:{id:routeId(req),userId:actor(req).user.id},include:orderInclude}))));
consumer.get("/orders/:id/handover",async(req,res)=>{
  const o=await db.order.findFirstOrThrow({where:{id:routeId(req),userId:actor(req).user.id},include:{pool:true}});
  check(o.pool.status==="DELIVERED_AT_HUB" && o.status==="READY_FOR_PICKUP" && o.handoverSalt && o.handoverHash,409,"PASS_UNAVAILABLE","The pass is available at the hub until it is used.");
  res.setHeader("Cache-Control","no-store");
  res.json({code:codeFor(o.id,o.handoverSalt),expiresAt:null});
});
consumer.post("/orders/:id/dispute",async(req,res)=>{
  const a=actor(req).user;
  const b=z.object({category:z.enum(["NON_DELIVERY","WRONG_PRODUCT","QUANTITY_MISMATCH","PAYMENT_ISSUE"]),description:z.string().trim().min(1).max(2000),evidenceUrl:z.url({protocol:/^https$/}).max(2048).optional()}).parse(req.body);
  res.status(201).json(await mutate(req,"dispute",async tx=>{
    const o=await tx.order.findFirstOrThrow({where:{id:routeId(req),userId:a.id}});
    await lockPool(tx,o.poolId);
    check(["ESCROW_HELD","READY_FOR_PICKUP","COLLECTED"].includes(o.status) && o.escrowState!=="REFUNDED_SIMULATED",409,"DISPUTE_UNAVAILABLE","This order is not eligible for a dispute.");
    check(!await tx.dispute.findFirst({where:{orderId:o.id,status:{in:["OPEN","UNDER_REVIEW"]}}}),409,"OPEN_DISPUTE","An open dispute already exists for this order.");
    const d=await tx.dispute.create({data:{orderId:o.id,...b},include:disputeInclude});
    await audit(tx,o.poolId,a.id,"DISPUTE_OPENED",{disputeId:d.id,category:d.category});
    return disputeView(d);
  }));
});
consumer.get("/disputes",async(req,res)=>res.json((await db.dispute.findMany({where:{order:{userId:actor(req).user.id}},include:disputeInclude,orderBy:{createdAt:"desc"}})).map(disputeView)));
consumer.get("/notifications",async(req,res)=>res.json((await db.notification.findMany({where:{userId:actor(req).user.id},orderBy:{createdAt:"desc"}})).map(notificationView)));
consumer.post("/notifications/:id/read",async(req,res)=>{
  const n=await db.notification.findFirstOrThrow({where:{id:routeId(req),userId:actor(req).user.id}});
  res.json(notificationView(await db.notification.update({where:{id:n.id},data:{read:true,readAt:n.readAt??new Date()}})));
});
consumer.post("/notifications/device",async(req,res)=>{
  const a=actor(req).user;
  const {token}=z.object({token:z.string().min(8).max(2048)}).parse(req.body);
  await db.device.upsert({where:{token},create:{token,userId:a.id},update:{userId:a.id}});
  res.json({success:true});
});
consumer.post("/onboarding/events",async(req,res)=>{
  const b=z.object({event:z.string().min(1).max(80),sessionId:z.string().min(1).max(128),step:z.union([z.string().max(40),z.number().int()]).optional()}).parse(req.body);
  await db.onboardingEvent.create({data:{...b,step:b.step?.toString()}});
  res.status(201).json({success:true});
});
