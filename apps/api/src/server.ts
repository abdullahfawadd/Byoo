import { createServer } from "node:http";
import { Server } from "socket.io";
import { createApp } from "./app.js";
import { db,redis,secret } from "./db.js";
import { allowedOrigins } from "./auth.js";
import { verifySandbox } from "./stripe-check.js";
import { startWorkers } from "./workers.js";

secret();
const http=createServer(createApp());
const io=new Server(http,{cors:{origin:allowedOrigins(),credentials:true},maxHttpBufferSize:16384});
const sub=redis.duplicate();
sub.on("error",err=>console.error("Realtime subscriber:",err.name));
await sub.subscribe("byoo:pool-updates");
sub.on("message",(_,raw)=>{
  try{const e=JSON.parse(raw);io.to("pool:"+e.poolId).emit("pool:update",e)}catch{}
});
io.on("connection",socket=>{
  socket.on("pool:subscribe",async(input:unknown)=>{
    const poolId=typeof input==="string"?input:input && typeof input==="object" && "poolId" in input?input.poolId:null;
    if(typeof poolId!=="string" || !/^[0-9a-f-]{36}$/i.test(poolId) || socket.rooms.size>32) return;
    await socket.join("pool:"+poolId);
    try{const latest=await redis.get("byoo:progress:"+poolId);if(latest)socket.emit("pool:update",JSON.parse(latest))}catch{}
  });
  socket.on("pool:unsubscribe",(input:unknown)=>{
    const id=typeof input==="string"?input:input && typeof input==="object" && "poolId" in input?input.poolId:null;
    if(typeof id==="string") void socket.leave("pool:"+id);
  });
});
const stopWorkers=await startWorkers();
const port=Number(process.env.PORT??4000);
http.listen(port,()=>console.info("Byoo API listening on port "+port));
void verifySandbox().catch(error=>console.warn("Byoo sandbox check failed",error?.code??error?.name));
let shuttingDown=false;
async function shutdown(){
  if(shuttingDown)return;shuttingDown=true;
  await new Promise<void>(done=>io.close(()=>done()));
  await stopWorkers();await sub.quit();await redis.quit();await db.$disconnect();
}
process.on("SIGTERM",()=>void shutdown());
process.on("SIGINT",()=>void shutdown());
