import { createHash, randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { db, Prisma, type Tx } from "./db.js";
import type { User } from "./generated/prisma/client.js";

export class Fault extends Error {
  constructor(public status: number, public code: string, message: string) {super(message)}
}
export function check(condition: unknown, status: number, code: string, message: string): asserts condition {
  if (!condition) throw new Fault(status, code, message);
}
export interface Actor {user: User; sessionId: string; surface: string; csrf: string}
declare global { namespace Express { interface Request { actor?: Actor; requestId: string } } }
export function actor(req: Request): Actor {
  check(req.actor, 401, "UNAUTHENTICATED", "Please sign in to continue.");
  return req.actor;
}
export function admin(req: Request, platformOnly=false) {
  const a = actor(req);
  check(a.user.role==="PLATFORM_ADMIN" || (!platformOnly && a.user.role==="LBI_ADMIN"),403,"FORBIDDEN","An authorized administrator is required.");
  return a.user;
}
export function scopeAdmin(user:User, sector:string) {
  check(user.role==="PLATFORM_ADMIN" || (user.role==="LBI_ADMIN" && user.sector===sector),403,"FORBIDDEN","This hub is outside your assigned sector.");
}
export const digest=(v:string)=>createHash("sha256").update(v).digest("hex");
function retryableTransactionError(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2034" || error.code === "P2002") return true;
  if (error.code !== "P2010") return false;
  const adapter = error.meta?.driverAdapterError as { cause?: { originalCode?: string; code?: string } } | undefined;
  const state = adapter?.cause?.originalCode ?? adapter?.cause?.code
    ?? (typeof error.meta?.code === "string" ? error.meta.code : undefined);
  // Prisma's adapter can wrap the PostgreSQL state in P2010 for a raw row lock.
  return state === "40001" || state === "40P01"
    || /Raw query failed\. Code: `(?:40001|40P01)`/.test(error.message);
}
const canonical = (v:unknown): string =>
  Array.isArray(v) ? "["+v.map(canonical).join(",")+"]" :
  v && typeof v==="object" ? "{"+Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,val])=>JSON.stringify(k)+":"+canonical(val)).join(",")+"}" : JSON.stringify(v);
export async function mutate<T>(req:Request,operation:string,work:(tx:Tx)=>Promise<T>) {
  const actorId=actor(req).user.id;
  const supplied=req.header("Idempotency-Key") ?? req.header("X-Idempotency-Key") ?? req.body?.idempotencyKey;
  const key=supplied ?? (["join","checkout","settle"].includes(operation)?undefined:randomUUID());
  check(typeof key==="string" && key.trim().length>=1 && key.length<=160,400,"IDEMPOTENCY_KEY_REQUIRED","Supply a unique Idempotency-Key for this action.");
  const hash=digest(canonical({params:req.params,body:req.body}));
  // Serialize duplicate submissions even while the first transaction is still uncommitted.
  for(let attempt=0;;attempt++) {
    try {
      return await db.$transaction(async tx=>{
        const lockId=actorId+"/"+operation+"/"+key;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockId}, 0))`;
        const where={actorId_operation_key:{actorId,operation,key}};
        const replay=await tx.replay.findUnique({where});
        if(replay) {
          check(hash===replay.hash,409,"IDEMPOTENCY_CONFLICT","This key has already been used for a different request.");
          return replay.response as T;
        }
        const result=await work(tx);
        await tx.replay.create({data:{actorId,operation,key,hash,response:JSON.parse(JSON.stringify(result))}});
        return result;
      },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:15000,timeout:45000});
    } catch(err) {
      if (!retryableTransactionError(err) || attempt >= 7) throw err;
      await new Promise(resolve=>setTimeout(resolve,Math.min(250,5*2**attempt)+Math.random()*20));
    }
  }
}
export async function lockPool(tx:Tx,id:string) {
  check(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),404,"POOL_NOT_FOUND","Pool was not found.");
  const rows=await tx.$queryRaw<{id:string}[]>`SELECT id FROM "Pool" WHERE id=${id}::uuid FOR UPDATE`;
  check(rows.length,404,"POOL_NOT_FOUND","Pool was not found.");
  return tx.pool.findUniqueOrThrow({where:{id},include:{location:true}});
}
export async function audit(tx:Tx,poolId:string|null,actorId:string|null,type:string,payload:Prisma.InputJsonObject={}) {
  return tx.audit.create({data:{poolId,actorId,type,payload,payloadHash:digest(canonical(payload))}});
}
export async function milestone(tx:Tx,poolId:string,actorId:string|null,status:string) {
  await tx.pool.update({where:{id:poolId},data:{status}});
  await audit(tx,poolId,actorId,status);
  const members=await tx.order.findMany({
    where:{poolId,...(status==="DELIVERED_AT_HUB"?{status:"READY_FOR_PICKUP" as const}:{})},
    select:{userId:true},distinct:["userId"],
  });
  const message=milestoneMessages[status]??{title:"Pool update",body:"Open your pool tracker to see the latest status."};
  if(members.length) await tx.notification.createMany({data:members.map(({userId})=>({userId,poolId,...message}))});
}

const milestoneMessages: Record<string,{title:string;body:string}> = {
  THRESHOLD_MET:{title:"Pool minimum reached",body:"Open My pools to check your checkout deadline."},
  LBI_APPROVED:{title:"Pool approved",body:"Track fulfillment and collection in My pools."},
  DISPATCHED_SIMULATED:{title:"On the way to the hub",body:"The demo shipment has been dispatched. We’ll update My pools when collection opens."},
  DELIVERED_AT_HUB:{title:"Ready for collection",body:"Open My pools for hub directions and your private collection pass."},
  COMPLETED:{title:"Pool completed",body:"Collection is complete. Open My pools to see your order."},
  CANCELLED_EXPIRED:{title:"Pool expired",body:"Open My pools to check your order and simulated payment status."},
  CANCELLED_LBI_REJECTED:{title:"Pool cancelled",body:"Open My pools to check your order and simulated payment status."},
  CANCELLED_MAX_RADIUS_UNVIABLE:{title:"Pool cancelled",body:"The group didn’t reach its minimum within the available radius."},
};
export function identify(req:Request,res:Response,next:NextFunction) {
  req.requestId=randomUUID();
  res.setHeader("X-Request-Id",req.requestId);
  next();
}
export function errors(err:unknown,req:Request,res:Response,_next:NextFunction) {
  let f=err instanceof Fault ? err : new Fault(500,"INTERNAL_ERROR","The request could not be completed.");
  if(err instanceof ZodError) f=new Fault(400,"VALIDATION_ERROR",err.issues.map(i=>i.path.join(".")+" "+i.message).join(", "));
  if(err instanceof Prisma.PrismaClientKnownRequestError && err.code==="P2025") f=new Fault(404,"NOT_FOUND","The requested record was not found.");
  if(err instanceof Prisma.PrismaClientKnownRequestError && err.code==="P2002") f=new Fault(409,"CONFLICT","A matching record already exists.");
  if(err instanceof SyntaxError && "status" in err) f=new Fault(400,"INVALID_JSON","Request body must be valid JSON.");
  if(f.status>=500) console.error(JSON.stringify({requestId:req.requestId,kind:err instanceof Error?err.name:"error",code:err instanceof Prisma.PrismaClientKnownRequestError?err.code:undefined}));
  res.status(f.status).json({error:{code:f.code,message:f.message,requestId:req.requestId}});
}
