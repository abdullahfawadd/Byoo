import express from "express";
import helmet from "helmet";
import { db,redis } from "./db.js";
import { identify,errors,Fault,check } from "./http.js";
import { authenticate,authRoutes,allowedOrigins,hmac } from "./auth.js";
import { consumer } from "./consumer.js";
import { ops } from "./fulfillment.js";
import { analytics } from "./analytics.js";
import { sandbox } from "./jazzcash-routes.js";

export function createApp(){
  const app=express();
  app.disable("x-powered-by");
  app.use(identify,helmet(),express.json({limit:"48kb"}));
  app.use((req,res,next)=>{
    const origin=req.header("Origin");
    if(origin && !allowedOrigins().includes(origin)) return next(new Fault(403,"UNTRUSTED_ORIGIN","This origin is not allowed."));
    if(origin){res.header("Access-Control-Allow-Origin",origin);res.header("Access-Control-Allow-Credentials","true");res.vary("Origin");}
    res.header("Access-Control-Expose-Headers","X-CSRF-Token, X-Request-Id");
    if(req.method==="OPTIONS"){
      res.header("Access-Control-Allow-Headers","Authorization, Content-Type, Idempotency-Key, X-Idempotency-Key, X-CSRF-Token");
      res.header("Access-Control-Allow-Methods","GET, POST, PUT, OPTIONS");res.sendStatus(204);return;
    }
    next();
  });
  app.get(["/health","/v1/health"],(_req,res)=>res.json({status:"ok",service:"byoo-api"}));
  app.get(["/ready","/v1/health/ready"],async(_req,res)=>{
    try {await Promise.all([db.$queryRaw`SELECT PostGIS_Version()`,redis.ping()]);res.json({status:"ready",database:"up",redis:"up"});}
    catch{res.status(503).json({status:"unavailable"});}
  });
  app.use("/v1",async(req,res,next)=>{
    res.header("Cache-Control","no-store");
    if(req.method==="POST" && (req.path.startsWith("/auth/") || req.path==="/onboarding/events")){
      const window=Math.floor(Date.now()/60000);
      const key="byoo:request-limit:"+hmac(req.ip??"local")+":"+window;
      const count=await redis.incr(key);if(count===1)await redis.expire(key,65);
      check(count<=120,429,"RATE_LIMIT","Please try again shortly.");
    }
    next();
  },authenticate,authRoutes,consumer,ops,analytics,sandbox);
  app.use((_req,_res,next)=>next(new Fault(404,"NOT_FOUND","Route was not found.")));
  app.use(errors);
  return app;
}
