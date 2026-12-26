import { Queue, Worker } from "bullmq";
import { redisUrl } from "./db.js";

// Never persist full Stripe payloads or signature headers in Redis.
export type StripeDelivery = {
  id:string; kind:string; objectId:string; intent?:string; charge?:string; probe:boolean;
};
const queueName="byoo-stripe-sandbox";
const url=new URL(redisUrl);
const connection={
  host:url.hostname,port:Number(url.port||6379),db:Number(url.pathname.slice(1)||0),
  username:decodeURIComponent(url.username)||undefined,password:decodeURIComponent(url.password)||undefined,
  ...(url.protocol==="rediss:"?{tls:{}}:{})
};
let producer:Queue<StripeDelivery>|undefined;

export async function enqueueStripe(delivery:StripeDelivery){
  if(!producer){
    producer=new Queue<StripeDelivery>(queueName,{
      connection:{...connection,maxRetriesPerRequest:1,connectTimeout:3000},
      defaultJobOptions:{attempts:10,backoff:{type:"exponential",delay:2000},
        removeOnComplete:1000,removeOnFail:1000}
    });
    producer.on("error",err=>console.error("Stripe queue unavailable",err.name));
  }
  const receipt=producer.add("reconcile",delivery,{jobId:delivery.id}).then(async job=>{
    // Manual resends can recover a job that exhausted automatic retries.
    if(await job.isFailed())await job.retry();
  });
  // If Redis stalls, ask Stripe to retry. Late writes share the same event ID.
  let timer:NodeJS.Timeout|undefined;
  try{
    await Promise.race([receipt,new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>reject(new Error("Stripe queue timeout")),3500);
    })]);
  }finally{clearTimeout(timer);}
}

export function startStripeWorker(processDelivery:(delivery:StripeDelivery)=>Promise<void>){
  const worker=new Worker<StripeDelivery>(queueName,job=>processDelivery(job.data),{connection,concurrency:2});
  worker.on("error",err=>console.error("Stripe worker unavailable",err.name));
  worker.on("failed",(job,err)=>console.warn("Stripe delivery failed",job?.id,job?.attemptsMade,err.name));
  return async()=>{await worker.close();await producer?.close();producer=undefined;};
}
