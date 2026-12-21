import type { Pool,Sector,Product } from "./generated/prisma/client.js";
import { db,hours,Prisma } from "./db.js";
const endpoints = {
  "metrics": "/v1/ai/metrics",
  "hot-opportunities": "/v1/ai/hot-opportunities",
  "predict-viability": "/v1/ai/predict-viability",
  "optimize-radius": "/v1/ai/optimize-radius",
} as const;
type MlEndpoint = keyof typeof endpoints;
export type OpportunityQuery = {sector?:string; productSku?:string; limit?:number};

function inferenceOrigin() {
  const configured = process.env.ML_URL ?? process.env.AI_SERVICE_URL
    ?? (process.env.NODE_ENV === "production" ? undefined : "http://localhost:8000");
  if (!configured) throw new Error("Configure the ML service origin");
  const url = new URL(configured);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash)
    throw new Error("ML service configuration must be an origin");
  const developmentLoopback = process.env.NODE_ENV !== "production" &&
    ["localhost","127.0.0.1","[::1]"].includes(url.hostname);
  const renderHostport = process.env.ML_HOSTPORT;
  const renderPrivateHost = Boolean(renderHostport && /^[a-z0-9-]+(?::\d+)?$/i.test(renderHostport) &&
    url.origin === new URL("http://" + renderHostport).origin);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && (developmentLoopback || renderPrivateHost)))
    throw new Error("Use HTTPS or the configured private inference service");
  return url.origin;
}

export async function ml(endpoint:MlEndpoint,body?:unknown,query?:OpportunityQuery) {
  const token=process.env.INTERNAL_API_TOKEN??process.env.INTERNAL_API_KEY;
  const target = new URL(endpoints[endpoint], inferenceOrigin());
  if (query?.sector) target.searchParams.set("sector",query.sector);
  if (query?.productSku) target.searchParams.set("productSku",query.productSku);
  if (query?.limit !== undefined) target.searchParams.set("limit",String(query.limit));
  const response=await fetch(target,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(endpoint==="predict-viability"?4500:1800)});
  if(!response.ok) throw new Error("ML service unavailable");
  return response.json();
}
export async function nearbyCompetitors(productId:string,lat:number,lng:number,poolId?:string) {
  const [row]=await db.$queryRaw<{total:number}[]>`SELECT COUNT(*)::int AS total FROM "Pool"
    WHERE "productId"=${productId} AND status='FORMING' AND "expiresAt">now()
    ${poolId ? Prisma.sql`AND id<>${poolId}::uuid` : Prisma.empty}
    AND ST_DWithin(center,ST_SetSRID(ST_MakePoint(${lng},${lat}),4326)::geography,10000,true)`;
  return row.total;
}
export function features(pool:Pool,sector:Sector,product?:Product,participantCount=1,recentQuantity=pool.quantity,competitors=0) {
  const at=new Date();
  const local=new Date(at.getTime()+hours(5));
  const elapsedHours=Math.max(.1,(at.getTime()-pool.createdAt.getTime())/hours(1));
  const fillRatio=pool.quantity/pool.moq;
  const remainingHours=(Math.min(pool.expiresAt.getTime(),pool.createdAt.getTime()+hours(72))-at.getTime())/hours(1);
  return {sector:pool.sector,productSku:product?.sku??pool.productId,currentRadiusKm:pool.radiusKm,currentQuantity:pool.quantity,targetMoq:pool.moq,participantCount:Math.min(pool.quantity,participantCount),joinVelocity:fillRatio/elapsedHours,recentJoinVelocity:recentQuantity/pool.moq/Math.min(2,elapsedHours),competingActivePools:competitors,elapsedHours,remainingHours,radiusExpansionsCount:pool.expansions,weekday:(local.getUTCDay()+6)%7,hourOfDay:local.getUTCHours(),fillRatio,remainingMin:remainingHours*60,sectorDensity:sector.density};
}
export type Features=ReturnType<typeof features>;
export function wire({fillRatio:_fill,remainingMin:_minutes,sectorDensity:_density,...payload}:Features){return payload}
export function fallback(f:Features) {
  const probability=Math.min(.98,Math.max(.02,.22+.56*f.fillRatio+.12*Math.min(1,f.remainingMin/2880)+.1*Math.min(1,f.joinVelocity)));
  return {probability,healthScore:Math.round(100*probability),modelVersion:"rules-fallback-v1",timestamp:new Date().toISOString(),explanation:["Fallback estimate uses fill, remaining time, and joining velocity."],fallback:true};
}
export async function predict(f:Features) {
  try {
    const value=await ml("predict-viability",wire(f));
    if(typeof value.probability==="number" && value.probability>=0 && value.probability<=1 &&
        typeof value.modelVersion==="string" && value.modelVersion.startsWith("xgb-") && value.fallback===false) {
      return {...value,healthScore:Math.round(100*value.probability),
        explanation:Array.isArray(value.explanation)?value.explanation.filter((s:unknown)=>typeof s==="string").slice(0,3):[]};
    }
  } catch {}
  return fallback(f);
}
export function decision(f:Features,p:number) {
  if(f.remainingMin<=0) return {action:"CANCELLED_EXPIRED",step:0};
  if(f.currentRadiusKm>=10 && (p<.35 || f.joinVelocity<.15)) return {action:"CANCELLED_MAX_RADIUS_UNVIABLE",step:0};
  if(f.remainingMin<=120 && f.currentRadiusKm<10 && p>=.35 && p<.85) {
    const step=f.fillRatio<.5 && f.sectorDensity.toUpperCase()==="LOW"?2:f.fillRatio<.75?1:.5;
    return {action:"RADIUS_EXPANDED",step:Math.min(step,10-f.currentRadiusKm)};
  }
  return {action:"HOLD",step:0};
}
