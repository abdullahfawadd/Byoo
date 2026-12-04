import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { estimateOrder,sectors } from "@byoo/contracts";
import { admin,actor,check,mutate,audit } from "./http.js";
import { db,hours } from "./db.js";
import { orderInclude,orderView,productView } from "./views.js";
import { ml,wire,features,predict } from "./ai.js";
import { observed } from "./workers.js";

export const analytics=Router();
async function metrics(){
  try{return await ml("metrics")}catch{return null}
}
async function dashboard(){
  const [users,pools,orders,entries]=await Promise.all([db.user.count(),db.pool.findMany(),db.order.findMany(),db.ledgerEntry.findMany({where:{action:"RELEASED_SIMULATED",account:"CONSUMER_HOLD"},select:{amount:true,createdAt:true,order:{select:{poolId:true}}}})]);
  const completed=pools.filter(p=>p.status==="COMPLETED");
  const durations=completed.flatMap(p=>{
    const entry=entries.find(e=>e.order.poolId===p.id);
    return entry?[(entry.createdAt.getTime()-p.createdAt.getTime())/hours(1)]:[];
  });
  return {users,activePools:pools.filter(p=>!p.status.startsWith("CANCELLED")&&p.status!=="COMPLETED").length,pendingApprovals:pools.filter(p=>p.status==="THRESHOLD_MET").length,completedPools:completed.length,cancelledPools:pools.filter(p=>p.status.startsWith("CANCELLED")).length,orders:orders.length,simulatedVolume:entries.reduce((n,e)=>n-e.amount,0),consumerSavings:orders.filter(o=>o.escrowState==="RELEASED_SIMULATED").reduce((n,o)=>n+estimateOrder(o.quantity,o.retail,o.wholesale).netSavings,0),averageCompletionHours:durations.length?durations.reduce((a,b)=>a+b,0)/durations.length:null,sectorDemand:sectors.map(s=>({sector:s.id,quantity:pools.filter(p=>p.sector===s.id).reduce((n,p)=>n+p.quantity,0)})),syntheticPools:pools.length};
}
analytics.get("/admin/dashboard",async(req,res)=>{admin(req,true);res.json(await dashboard())});
const weekOf=(d:Date)=>{
  const at=new Date(d);at.setUTCHours(0,0,0,0);at.setUTCDate(at.getUTCDate()-(at.getUTCDay()+6)%7);
  return at.toISOString().slice(0,10);
};
async function report(){
  const [pools,orders,users,products]=await Promise.all([db.pool.findMany(),db.order.findMany({include:{pool:{select:{sector:true}}},orderBy:{createdAt:"desc"}}),db.user.findMany({select:{createdAt:true}}),db.product.findMany()]);
  const weeks=new Map<string,{week:string;created:number;completed:number;cancelled:number;registrations:number}>();
  for(let i=7;i>=0;i--){const week=weekOf(new Date(Date.now()-hours(24*7*i)));weeks.set(week,{week,created:0,completed:0,cancelled:0,registrations:0})}
  for(const p of pools){const w=weeks.get(weekOf(p.createdAt));if(w){w.created++;if(p.status==="COMPLETED")w.completed++;if(p.status.startsWith("CANCELLED"))w.cancelled++}}
  for(const u of users){const w=weeks.get(weekOf(u.createdAt));if(w)w.registrations++}
  return {weekly:[...weeks.values()],sectors:sectors.map(s=>{
    const pp=pools.filter(p=>p.sector===s.id);
    return {sector:s.id,pools:pp.length,quantity:pp.reduce((n,p)=>n+p.quantity,0),averageJoiningVelocity:pp.length?pp.reduce((n,p)=>n+p.quantity/p.moq/Math.max(.1,(Date.now()-p.createdAt.getTime())/hours(1)),0)/pp.length:0,netSavings:orders.filter(o=>o.pool.sector===s.id&&o.escrowState==="RELEASED_SIMULATED").reduce((n,o)=>n+estimateOrder(o.quantity,o.retail,o.wholesale).netSavings,0)};
  }),products:products.map(s=>({sku:s.sku,name:s.name,quantity:pools.filter(p=>p.productId===s.id).reduce((n,p)=>n+p.quantity,0)})),orders:orders.map(o=>({id:o.id,poolId:o.poolId,status:o.status,totalPayable:o.wholesale*o.quantity+o.fee,createdAt:o.createdAt.toISOString()}))};
}
analytics.get("/admin/analytics",async(req,res)=>{admin(req,true);res.json(await report())});
analytics.get("/admin/analytics/export",async(req,res)=>{
  admin(req,true);const r=await report();
  res.attachment("byoo-synthetic-orders.csv").type("text/csv").send(["order_id,pool_id,status,total_paisa,created_at",...r.orders.map(o=>[o.id,o.poolId,o.status,o.totalPayable,o.createdAt].join(","))].join("\r\n"));
});
analytics.get("/admin/heatmap",async(req,res)=>{
  admin(req,true);const r=await report();
  res.json({type:"FeatureCollection",features:r.sectors.map(s=>{const sector=sectors.find(i=>i.id===s.sector)!;return {type:"Feature",geometry:{type:"Point",coordinates:[sector.lng,sector.lat]},properties:s}})});
});
analytics.get("/admin/suppliers",async(req,res)=>{
  admin(req,true);
  const rows=await db.stock.findMany({include:{supplier:true,product:true},orderBy:{supplierId:"asc"}});
  res.json(rows.map(s=>({id:s.supplierId+"/"+s.productId,supplierName:s.supplierId,productName:s.product.name,targetMoq:s.product.moq,wholesalePrice:s.product.wholesale,stock:s.available,lat:s.supplier.lat,lng:s.supplier.lng,slaRating:s.supplier.rating,active:s.supplier.active})));
});
analytics.post("/admin/catalog/products",async(req,res)=>{
  const a=admin(req,true);
  const b=z.object({name:z.string().trim().min(2).max(120),sku:z.string().regex(/^[A-Z0-9-]{3,40}$/),categoryId:z.string().max(60),unit:z.string().min(1).max(80),retailPrice:z.number().int().positive().max(1_000_000),wholesalePrice:z.number().int().positive().max(1_000_000),targetMoq:z.number().int().positive().max(1000),description:z.string().max(1000).default(""),durationHours:z.number().int().min(48).max(72).default(48)}).parse(req.body);
  check(b.retailPrice>=b.wholesalePrice,400,"INVALID_PRICE","Retail benchmark must cover the wholesale price.");
  res.status(201).json(await mutate(req,"catalog-create",async tx=>{
    check(await tx.category.findUnique({where:{id:b.categoryId}}),400,"INVALID_CATEGORY","Select an existing category.");
    const product=await tx.product.create({data:{id:b.sku,sku:b.sku,name:b.name,pack:b.unit,categoryId:b.categoryId,description:b.description,retail:b.retailPrice,wholesale:b.wholesalePrice,moq:b.targetMoq,durationHours:b.durationHours},include:{category:true}});
    await audit(tx,null,a.id,"CATALOG_PRODUCT_CREATED",{productId:product.id});
    return productView(product);
  }));
});
analytics.get("/admin/ledger",async(req,res)=>{
  admin(req,true);
  const [rows,sums,refunds,release]=await Promise.all([db.order.findMany({include:orderInclude,orderBy:{createdAt:"desc"}}),db.ledgerEntry.groupBy({by:["account"],_sum:{amount:true}}),db.ledgerEntry.aggregate({where:{action:"REFUND_SIMULATED",account:"CONSUMER"},_sum:{amount:true}}),db.ledgerEntry.aggregate({where:{action:"RELEASED_SIMULATED",account:"CONSUMER_HOLD"},_sum:{amount:true}})]);
  const s=Object.fromEntries(sums.map(r=>[r.account,r._sum.amount??0]));
  res.json({orders:rows.map(orderView),totals:{held:s.CONSUMER_HOLD??0,released:-(release._sum.amount??0),refunded:refunds._sum.amount??0,supplier:s.SUPPLIER??0,lbi:s.LBI??0,platform:s.PLATFORM??0,residual:Object.values(s).reduce((n,v)=>n+v,0)}});
});
analytics.get("/admin/audit-logs",async(req,res)=>{
  admin(req,true);const logs=await db.audit.findMany({orderBy:{createdAt:"desc"},take:500});
  res.json(logs.map(l=>({id:l.id,actorId:l.actorId,action:l.type,entityId:l.poolId??l.actorId??l.id,details:l.payload,createdAt:l.createdAt.toISOString()})));
});
analytics.get("/admin/ai/metrics",async(req,res)=>{
  admin(req,true);
  const [m,traces]=await Promise.all([metrics(),db.audit.findMany({where:{type:{in:["AI_PREDICTION","AI_DECISION"]}},orderBy:{createdAt:"desc"},take:150})]);
  const models=Object.fromEntries(Object.entries(m?.models??{}).map(([name,v])=>{
    const model=v as Record<string,any>;
    const imp=model.featureImportance??m?.featureImportance??[];
    return [name,{...(model.holdout??model),threshold:model.classificationThreshold??model.threshold??m?.threshold??null,
      rocAucInterval:model.holdout95PercentInterval?.rocAuc,holdoutGroups:model.holdoutGroups??[],
      featureImportance:Array.isArray(imp)?Object.fromEntries(imp.map((i:{feature:string;weight:number})=>[i.feature,i.weight])):imp}];
  }));
  const pick=(type:string)=>traces.filter(t=>t.type===type).map(t=>({poolId:t.poolId,createdAt:t.createdAt.toISOString(),...(t.payload as object)}));
  res.json({modelVersion:m?.modelVersion??null,datasetVersion:m?.datasetVersion??null,trainedAt:m?.trainedAt??null,models,predictions:pick("AI_PREDICTION"),decisions:pick("AI_DECISION")});
});
analytics.get("/ai/candidates",async(req,res)=>{
  const token=process.env.INTERNAL_API_TOKEN;
  const provided=req.header("Authorization")??"";
  const expected="Bearer "+token;
  check(token && provided.length===expected.length && timingSafeEqual(Buffer.from(provided),Buffer.from(expected)),403,"FORBIDDEN","An internal service credential is required.");
  const pools=await db.pool.findMany({where:{status:"FORMING",expiresAt:{gt:new Date()}},include:{location:true,product:true},take:250});
  res.json(await Promise.all(pools.map(async p=>({poolId:p.id,...wire(await observed(p))}))));
});
analytics.get("/ai/hot-opportunities",async(req,res)=>{
  const q=z.object({sector:z.string().max(20).optional(),productSku:z.string().max(50).optional(),limit:z.coerce.number().int().min(1).max(50).optional()}).parse(req.query);
  const params=new URLSearchParams(Object.entries(q).map(([k,v])=>[k,String(v)]));
  try{res.json(await ml("hot-opportunities?"+params))}catch{res.status(503).json({error:{code:"ML_UNAVAILABLE",message:"Opportunity predictions are temporarily unavailable.",requestId:req.requestId}})}
});
analytics.post(["/ai/predict-viability","/ai/optimize-radius"],async(req,res)=>{
  actor(req);
  const path=req.path.split("/").pop()!;
  try{res.json(await ml(path,req.body))}catch{res.status(503).json({error:{code:"ML_UNAVAILABLE",message:"The model service is unavailable.",requestId:req.requestId}})}
});
