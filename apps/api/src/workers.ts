import { recoverPayments, processStripeDelivery } from "./payments.js";
import { startStripeWorker } from "./stripe-queue.js";
import { seed } from "../prisma/fixtures.js";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { SignJWT, importPKCS8 } from "jose";
import { db,redis,redisUrl,hours } from "./db.js";
import { lockPool,audit,milestone } from "./http.js";
import { cancelPool } from "./ledger.js";
import { features,wire,predict,decision,ml,nearbyCompetitors } from "./ai.js";
import type { Pool, Product, Sector } from "./generated/prisma/client.js";

export async function observed(p:Pool & {location:Sector;product:Product}){
  const active={poolId:p.id,status:{notIn:["CANCELLED_UNPAID","CANCELLED_CHECKOUT_TIMEOUT"]}};
  const [members,recent,competitors]=await Promise.all([
    db.order.findMany({where:active,distinct:["userId"],select:{userId:true}}),
    db.order.aggregate({where:{...active,createdAt:{gte:new Date(Date.now()-hours(2))}},_sum:{quantity:true}}),
    nearbyCompetitors(p.productId,p.lat,p.lng,p.id),
  ]);
  return features(p,p.location,p.product,members.length,recent._sum.quantity??0,competitors);
}
export async function evaluate(poolId:string) {
  const previous=await db.pool.findUnique({where:{id:poolId},include:{location:true,product:true}});
  if(!previous || !["FORMING","THRESHOLD_MET"].includes(previous.status)) return;
  const snapshot=await observed(previous);
  // Network inference happens outside the transaction. Re-read under lock before applying it.
  const forecast=previous.status==="FORMING" && snapshot.remainingHours>0?await predict(snapshot):null;
  let modelDecision:string|null=null;
  if(forecast && !forecast.fallback){
    try {
      const result=await ml("optimize-radius",{...wire(snapshot),sectorDensity:previous.location.density,createdAt:previous.createdAt.toISOString(),expiresAt:previous.expiresAt.toISOString(),now:new Date().toISOString(),lastJoinAt:previous.lastJoinAt?.toISOString()??null});
      modelDecision=typeof result.decision==="string"?result.decision:null;
    } catch {}
  }
  await db.$transaction(async tx=>{
    const p=await lockPool(tx,poolId);
    const at=new Date();
    const cutoff=Math.min(p.expiresAt.getTime(),p.createdAt.getTime()+hours(72));
    if(p.status==="THRESHOLD_MET"){
      if(!p.checkoutDeadline || p.checkoutDeadline>at) return;
      const unpaid=await tx.order.findMany({where:{poolId,status:"PLEDGED"}});
      if(!unpaid.length) return;
      for(const o of unpaid){
        await tx.order.update({where:{id:o.id},data:{status:"CANCELLED_CHECKOUT_TIMEOUT",escrowState:"CANCELLED_UNPAID"}});
        await audit(tx,p.id,null,"CANCELLED_CHECKOUT_TIMEOUT",{orderId:o.id,quantity:o.quantity});
      }
      await tx.pool.update({where:{id:p.id},data:{quantity:{decrement:unpaid.reduce((n,o)=>n+o.quantity,0)},checkoutDeadline:null}});
      if(at.getTime()>=cutoff) await cancelPool(tx,p,"CANCELLED_EXPIRED",null);
      else await milestone(tx,p.id,null,"FORMING");
      return;
    }
    if(p.status!=="FORMING") return;
    if(p.quantity>=p.moq && p.lastJoinAt && p.lastJoinAt.getTime()<=cutoff){
      await tx.pool.update({where:{id:p.id},data:{checkoutDeadline:new Date(Math.min(cutoff,at.getTime()+hours(6)))}});
      await milestone(tx,p.id,null,"THRESHOLD_MET");return;
    }
    if(at.getTime()>=cutoff){await cancelPool(tx,p,"CANCELLED_EXPIRED",null);return}
    if(!forecast || p.quantity!==previous.quantity || p.radiusKm!==previous.radiusKm || +p.expiresAt!==+previous.expiresAt) return;
    const latest={...snapshot,remainingMin:(cutoff-at.getTime())/60000};
    const outcome=decision(latest,forecast.probability);
    const newRadius=p.radiusKm+outcome.step;
    const details={decision:outcome.action,previousRadiusKm:p.radiusKm,proposedRadiusKm:newRadius,finalRadiusKm:newRadius,probability:forecast.probability,modelVersion:forecast.modelVersion,explanation:forecast.explanation,fallback:forecast.fallback,modelDecision};
    await tx.pool.update({where:{id:p.id},data:{healthScore:forecast.healthScore,lastEvaluation:at,
      forecastQuantity:p.quantity,forecastModel:forecast.modelVersion,forecastReasons:forecast.explanation}});
    await audit(tx,p.id,null,"AI_DECISION",details);
    if(outcome.action==="CANCELLED_MAX_RADIUS_UNVIABLE") await cancelPool(tx,p,outcome.action,null);
    if(outcome.action==="RADIUS_EXPANDED"){
      await tx.pool.update({where:{id:p.id},data:{
        // The inference snapshot predates both the new radius and the extended cutoff.
        forecastQuantity:null,forecastModel:null,forecastReasons:[],healthScore:null,
        radiusKm:newRadius,expansions:{increment:1},expiresAt:new Date(Math.min(p.createdAt.getTime()+hours(72),p.expiresAt.getTime()+hours(4)))}});
      await audit(tx,p.id,null,"RADIUS_EXPANDED",details);
      const followers=await tx.order.findMany({where:{poolId:p.id},distinct:["userId"],select:{userId:true}});
      await tx.notification.createMany({data:followers.map(o=>({userId:o.userId,poolId:p.id,title:"Pool radius expanded",body:"Your pool now reaches "+newRadius+" km.",type:"RADIUS_EXPANDED"}))});
    }
  });
}
let fcmToken:{value:string;expires:number}|null=null;
async function sendFcm(token:string,title:string,body:string,poolId:string|null){
  const raw=process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if(!raw) return;
  const service=JSON.parse(raw);
  if(!fcmToken || fcmToken.expires<Date.now()){
    const assertion=await new SignJWT({scope:"https://www.googleapis.com/auth/firebase.messaging"}).setProtectedHeader({alg:"RS256"}).setIssuer(service.client_email).setAudience("https://oauth2.googleapis.com/token").setIssuedAt().setExpirationTime("1h").sign(await importPKCS8(service.private_key,"RS256"));
    const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion}),signal:AbortSignal.timeout(5000)});
    if(!response.ok) throw new Error("FCM OAuth failed");
    fcmToken={value:(await response.json()).access_token,expires:Date.now()+3000_000};
  }
  const result=await fetch("https://fcm.googleapis.com/v1/projects/"+encodeURIComponent(service.project_id)+"/messages:send",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+fcmToken.value},body:JSON.stringify({message:{token,notification:{title,body},data:{poolId:poolId??""}}}),signal:AbortSignal.timeout(5000)});
  if(!result.ok) throw new Error("FCM delivery failed");
}
async function deliver(){
  const rows=await db.outbox.findMany({where:{sentAt:null},take:200,orderBy:{createdAt:"asc"}});
  for(const row of rows){
    const p=await db.pool.findUnique({where:{id:row.poolId},select:{quantity:true,status:true,moq:true,radiusKm:true}});
    if(p){
      const message=JSON.stringify({poolId:row.poolId,event:row.event,currentQuantity:p.quantity,targetMoq:p.moq,status:p.status,radiusKm:p.radiusKm});
      await redis.multi().set("byoo:progress:"+row.poolId,message,"EX",300).publish("byoo:pool-updates",message).exec();
    }
    await db.outbox.update({where:{id:row.id},data:{sentAt:new Date()}});
  }
  if(!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) return;
  const notifications=await db.notification.findMany({where:{sentAt:null},take:50,orderBy:{createdAt:"asc"},include:{user:{include:{devices:true}}}});
  for(const n of notifications){
    try{for(const d of n.user.devices) await sendFcm(d.token,n.title,n.body,n.poolId);
      await db.notification.update({where:{id:n.id},data:{sentAt:new Date()}});
    }catch{ /* The inbox copy remains available and the next run retries FCM. */ }
  }
}
export async function startWorkers(){
  const parsed=new URL(redisUrl);
  const connection={host:parsed.hostname,port:Number(parsed.port||6379),username:decodeURIComponent(parsed.username)||undefined,password:decodeURIComponent(parsed.password)||undefined,db:Number(parsed.pathname.slice(1)||0),...(parsed.protocol==="rediss:"?{tls:{}}:{})};
  const queue=new Queue("byoo-lifecycle",{connection,defaultJobOptions:{attempts:3,backoff:{type:"exponential",delay:2000},removeOnComplete:100,removeOnFail:100}});
  const worker=new Worker("byoo-lifecycle",async job=>{
    if(job.name==="refresh-demo"){
      if(process.env.BYOO_REFRESH_DEMO_POOLS!=="1") return;
      const available=await db.pool.count({where:{status:"FORMING",expiresAt:{gt:new Date()}}});
      if(available===0) await db.$transaction(seed,{timeout:120000});
      return;
    }
    if(job.name==="stripe-recovery") return recoverPayments();
    if(job.name==="delivery") return deliver();
    if(job.name==="evaluate") return evaluate(job.data.id);
    const pools=await db.pool.findMany({where:{status:{in:["FORMING","THRESHOLD_MET"]}},select:{id:true}});
    await queue.addBulk(pools.map(p=>({name:"evaluate",data:{id:p.id},opts:{jobId:"evaluate-"+p.id+"-"+Math.floor(Date.now()/60000)}})));
  },{connection,concurrency:4});
  worker.on("error",err=>console.error("Lifecycle worker:",err.name));
  await queue.upsertJobScheduler("stripe-recovery",{every:120000},{name:"stripe-recovery"});
  await queue.upsertJobScheduler("pool-tick",{every:60000},{name:"sweep"});
  await queue.upsertJobScheduler("event-delivery",{every:2000},{name:"delivery"});
  if(process.env.BYOO_REFRESH_DEMO_POOLS==="1"){
    await queue.upsertJobScheduler("demo-market-refresh",{every:15*60000},{name:"refresh-demo"});
  }
  const stopStripe=startStripeWorker(processStripeDelivery);
  return async()=>{await stopStripe();await worker.close();await queue.close()};
}
