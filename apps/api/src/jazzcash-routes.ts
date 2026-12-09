import { randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db } from "./db.js";
import { actor, admin, audit, check, lockPool } from "./http.js";
import { submitWallet, verifyReply, walletConfig, type Outcome } from "./jazzcash-sandbox.js";
import type { JazzCashSandboxAttempt } from "./generated/prisma/client.js";
import { enforceRateLimit,rateLimit } from "./rate-limit.js";

export const sandbox = Router();
const base = "/escrow/jazzcash-sandbox";
const orderId = z.string().uuid();
function config() {
  const cfg = walletConfig();
  check(cfg,503,"SANDBOX_UNAVAILABLE","JazzCash sandbox testing is unavailable.");
  return cfg;
}
function receipt(attempt: JazzCashSandboxAttempt) {
  // A process can stop after reserving or submitting. Expose uncertainty until signed evidence arrives.
  const abandoned = attempt.status === "PENDING" && attempt.providerCode === null &&
    Date.now() - attempt.createdAt.getTime() > 60000;
  return {status:abandoned ? "UNKNOWN" : attempt.status, reference:attempt.reference};
}

async function record(reference: string, result: Outcome, actorId: string) {
  return db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${reference}, 0))`;
    const attempt = await tx.jazzCashSandboxAttempt.findUniqueOrThrow({where:{reference},include:{order:{select:{poolId:true}}}});
    if (attempt.status === "VERIFIED" || attempt.status === "DECLINED") {
      check(result.status === attempt.status || result.status === "UNKNOWN" || result.status === "PENDING",
        409,"CONFLICTING_SANDBOX_RESULT","A different terminal sandbox result is already recorded.");
      return attempt;
    }
    if (attempt.providerCode && result.status === "UNKNOWN") return attempt;
    const saved = await tx.jazzCashSandboxAttempt.update({where:{reference},data:result});
    await audit(tx,attempt.order.poolId,actorId,"JAZZCASH_SANDBOX_RESULT",{reference,status:saved.status});
    return saved;
  });
}

sandbox.get(base+"/config",(_req,res)=>res.json({available:Boolean(walletConfig())}));

sandbox.get(base+"/orders/:id",async(req,res)=>{
  const owner = actor(req).user;
  const attempt = await db.jazzCashSandboxAttempt.findFirstOrThrow({
    where:{orderId:orderId.parse(req.params.id),actorId:owner.id},
  });
  res.json(receipt(attempt));
});

sandbox.post(base+"/checkout",rateLimit("wallet-checkout-client",40),async(req,res)=>{
  const owner = actor(req).user;
  check(owner.role === "CONSUMER",403,"FORBIDDEN","A consumer account is required.");
  await enforceRateLimit(res,"wallet-checkout",owner.id,12,60);
  const cfg = config();
  const {orderId:id} = z.object({orderId}).strict().parse(req.body);
  const key = req.header("Idempotency-Key");
  check(key && key.trim().length > 0 && key.length <= 160,400,"IDEMPOTENCY_KEY_REQUIRED","Supply an Idempotency-Key.");
  const reservation = await db.$transaction(async tx => {
    const requestLock = "jazzcash-sandbox/"+owner.id+"/"+key;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${requestLock}, 0))`;
    const prior = await tx.jazzCashSandboxAttempt.findUnique({where:{actorId_idempotencyKey:{actorId:owner.id,idempotencyKey:key}}});
    if (prior) {
      check(prior.orderId === id,409,"IDEMPOTENCY_CONFLICT","This key belongs to another order.");
      return {attempt:prior};
    }
    const owned = await tx.order.findFirstOrThrow({where:{id,userId:owner.id},select:{poolId:true}});
    const pool = await lockPool(tx,owned.poolId);
    const existing = await tx.jazzCashSandboxAttempt.findUnique({where:{orderId:id}});
    if (existing) return {attempt:existing};
    const order = await tx.order.findUniqueOrThrow({where:{id}});
    const now = new Date();
    check(order.status === "PLEDGED" && order.escrowState === "PENDING_CHECKOUT" &&
      pool.status === "THRESHOLD_MET" && pool.checkoutDeadline && pool.checkoutDeadline > now && pool.expiresAt > now,
      409,"CHECKOUT_WINDOW_CLOSED","Sandbox checkout requires a pledged order within its checkout window.");
    const amount = order.quantity * order.wholesale + order.fee;
    check(Number.isSafeInteger(amount) && amount > 0 && amount <= 2147483647,409,"INVALID_AMOUNT","The order amount exceeds the supported range.");
    const reference = "T"+randomBytes(9).toString("hex").toUpperCase();
    const attempt = await tx.jazzCashSandboxAttempt.create({
      data:{orderId:id,actorId:owner.id,idempotencyKey:key,amount,reference,status:"PENDING"},
    });
    await audit(tx,pool.id,owner.id,"JAZZCASH_SANDBOX_RESERVED",{reference,orderId:id,amount});
    return {attempt,expiry:new Date(Math.min(pool.checkoutDeadline.getTime(),pool.expiresAt.getTime(),now.getTime()+15*60000))};
  },{isolationLevel:"ReadCommitted"});
  if (!reservation.expiry) { res.json(receipt(reservation.attempt)); return; }
  const {reference,amount} = reservation.attempt;
  const result = await submitWallet(cfg,reference,amount,reservation.expiry);
  res.json(receipt(await record(reference,result,owner.id)));
});

// An operator can submit a signed original wallet response when the HTTP request timed out.
sandbox.post(base+"/reconcile",rateLimit("wallet-reconcile-client",40),async(req,res)=>{
  const operator = admin(req,true);
  await enforceRateLimit(res,"wallet-reconcile",operator.id,12,60);
  const cfg = config();
  const {reference,response} = z.object({reference:z.string().max(20),response:z.record(z.string(),z.unknown())}).strict().parse(req.body);
  const attempt = await db.jazzCashSandboxAttempt.findUniqueOrThrow({where:{reference}});
  const result = verifyReply(response,cfg,reference,attempt.amount);
  check(result.status !== "UNKNOWN",422,"UNVERIFIED_SANDBOX_RESULT","The wallet response could not be verified for this order.");
  res.json(receipt(await record(reference,result,operator.id)));
});
