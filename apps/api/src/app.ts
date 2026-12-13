import express from "express";
import helmet from "helmet";
import { db,redis } from "./db.js";
import { identify,errors,Fault } from "./http.js";
import { authenticate,authRoutes,allowedOrigins } from "./auth.js";
import { consumer } from "./consumer.js";
import { ops } from "./fulfillment.js";
import { analytics } from "./analytics.js";
import { payments, webhook } from "./payments.js";
import { rateLimit } from "./rate-limit.js";

export function createApp(){
  const app=express();
  app.disable("x-powered-by");
  // Render appends its nearest upstream address. Trust only the immediate proxy hop.
  if (process.env.RENDER === "true") app.set("trust proxy",1);
  app.use(identify,helmet());
  app.use((req,res,next)=>{
    const origin=req.header("Origin");
    const trustedOrigin=allowedOrigins().find(configured=>configured===origin);
    res.vary("Origin");
    if(origin && !trustedOrigin) return next(new Fault(403,"UNTRUSTED_ORIGIN","This origin is not allowed."));
    if(trustedOrigin){res.header("Access-Control-Allow-Origin",trustedOrigin);res.header("Access-Control-Allow-Credentials","true");}
    res.header("Access-Control-Expose-Headers","X-CSRF-Token, X-Request-Id");
    if(req.method==="OPTIONS"){
      res.header("Access-Control-Allow-Headers","Authorization, Content-Type, Idempotency-Key, X-Idempotency-Key, X-CSRF-Token");
      res.header("Access-Control-Allow-Methods","GET, POST, PUT, OPTIONS");res.sendStatus(204);return;
    }
    next();
  });
  app.get(["/health","/v1/health"],(_req,res)=>res.json({status:"ok",service:"byoo-api"}));
  let readyUntil = 0;
  let ready = false;
  let checkInFlight:Promise<void> | undefined;
  async function refreshReadiness() {
    try {
      const results = await Promise.allSettled([db.$queryRaw`SELECT PostGIS_Version()`,redis.ping()]);
      ready = results.every(result=>result.status === "fulfilled");
    } catch {
      ready = false;
    } finally {
      readyUntil = Date.now() + (ready ? 3000 : 1000);
      checkInFlight = undefined;
    }
  }
  app.get(["/ready","/v1/health/ready"],async(_req,res)=>{
    res.setHeader("Cache-Control","no-store");
    // Both aliases share one short-lived result and one request to each dependency.
    if (Date.now() >= readyUntil) {
      checkInFlight ??= refreshReadiness();
      await checkInFlight;
    }
    if (ready) res.json({status:"ready",database:"up",redis:"up"});
    else res.status(503).json({status:"unavailable"});
  });
  app.post("/v1/stripe/webhook",express.raw({type:"application/json",limit:"1mb"}),webhook);
  app.post("/v1/onboarding/events",rateLimit("onboarding-events",120));
  app.use("/v1",rateLimit("api",600),express.json({limit:"48kb"}),(_req,res,next)=>{
    res.header("Cache-Control","no-store");
    next();
  },authenticate,authRoutes,consumer,ops,analytics,payments);
  app.use((_req,_res,next)=>next(new Fault(404,"NOT_FOUND","Route was not found.")));
  app.use(errors);
  return app;
}
