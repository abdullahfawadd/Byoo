import type { Response } from "express";
import { createHmac } from "node:crypto";
import { rateLimit as expressRateLimit } from "express-rate-limit";
import { redis, secret } from "./db.js";
import { Fault } from "./http.js";

// The increment and expiry are one operation. A lost worker cannot leave a permanent bucket.
const takeSlot = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('TTL', KEYS[1])}`;

export async function enforceRateLimit(
  res:Response, scope:string, subject:string, maximum:number, windowSeconds:number,
) {
  const [count,ttl] = await consume(scope,subject,windowSeconds);
  if (count > maximum) {
    res.setHeader("Retry-After",String(Math.max(1,ttl)));
    throw new Fault(429,"RATE_LIMIT","Please try again shortly.");
  }
}

function redisKey(scope:string,subject:string) {
  const hash = createHmac("sha256",secret()).update(scope).update("\0").update(subject).digest("hex");
  return "byoo:limit:v2:"+hash;
}

async function consume(scope:string,subject:string,windowSeconds:number) {
  try {
    return await redis.eval(takeSlot,1,redisKey(scope,subject),windowSeconds) as [number,number];
  } catch {
    throw new Fault(503,"RATE_LIMIT_UNAVAILABLE","Please try again shortly.");
  }
}

export function rateLimit(scope:string, maximum:number, windowSeconds=60) {
  return expressRateLimit({
    limit: maximum, windowMs: windowSeconds * 1000,
    identifier: scope, standardHeaders: "draft-8", legacyHeaders: false,
    passOnStoreError: false,
    handler: (_req,_res,next)=>next(new Fault(429,"RATE_LIMIT","Please try again shortly.")),
    store: {
      prefix: scope + ":",
      async increment(key) {
        const [totalHits,ttl] = await consume(scope,key,windowSeconds);
        return {totalHits, resetTime:new Date(Date.now()+Math.max(1,ttl)*1000)};
      },
      async decrement(key) {
        await redis.eval("if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then redis.call('DECR', KEYS[1]) end",
          1,redisKey(scope,key));
      },
      async resetKey(key) { await redis.del(redisKey(scope,key)); },
    },
  });
}
