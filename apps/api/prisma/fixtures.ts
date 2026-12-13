import { createHash } from "node:crypto";
import { emailSchema } from "../src/email-otp.js";
import { sectors } from "@byoo/contracts";
import { hours } from "../src/db.js";
import { audit } from "../src/http.js";
import { post,total,newPass,settle } from "../src/ledger.js";
import type { Tx } from "../src/db.js";

const catalog=[
  ["RICE-5KG","Super Kernel Basmati Rice","5 kg pack","staples",245000,209000,40],
  ["ATTA-10KG","Chakki Fine Wheat Atta","10 kg bag","staples",190000,168000,60],
  ["OIL-5L","Pure Cooking Oil","5 litre tin","oils",380000,338000,50],
  ["TEA-900G","Premium Danedar Black Tea","900 g pack","beverages",165000,143000,50],
  ["GHEE-5KG","Dalda / Habib Banaspati Ghee","5 kg tin","oils",295000,235000,40],
  ["DAAL-5KG","Chana Daal / Split Chickpeas","5 kg pack","pulses",165000,132000,40],
] as const;
const stableId=(name:string)=>{
  const s=createHash("sha256").update("byoo-fixture-v1:"+name).digest("hex");
  return [s.slice(0,8),s.slice(8,12),"4"+s.slice(13,16),"8"+s.slice(17,20),s.slice(20,32)].join("-");
};
export async function seed(tx:Tx){
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(41194119)`;
  for(const s of sectors){
    const data={lat:s.lat,lng:s.lng,hub:s.label+" Markaz community hub",density:s.density};
    await tx.sector.upsert({where:{id:s.id},create:{id:s.id,...data},update:{}});
  }
  for(const [id,name] of [["staples","Staples"],["beverages","Beverages"],["pulses","Pulses"],["oils","Oils & ghee"]]){
    await tx.category.upsert({where:{id},create:{id,name},update:{}});
  }
  const sup="SYNTH-SUPPLIER-01";
  for(const [sid,lat,lng,rating] of [[sup,33.645,73.004,4.8],["SYNTH-SUPPLIER-02",33.670,73.044,4.5]] as const)
    await tx.supplier.upsert({where:{id:sid},create:{id:sid,lat,lng,rating},update:{}});
  for(const [sku,name,pack,categoryId,retail,wholesale,moq] of catalog){
    await tx.product.upsert({where:{id:sku},create:{id:sku,sku,name,pack,categoryId,description:"A sealed "+pack+" of "+name.toLowerCase()+" from the Islamabad synthetic wholesale catalog.",retail,wholesale,moq},update:{}});
    for(const supplierId of [sup,"SYNTH-SUPPLIER-02"]){
      await tx.stock.upsert({where:{supplierId_productId:{supplierId,productId:sku}},create:{supplierId,productId:sku,available:10000},update:{}});
    }
  }
  const hosted=process.env.NODE_ENV==="production";
  // Keep the legacy fixture IDs so existing orders and audit entries retain their owners.
  const operatorEmail=(configured:string|undefined,local:string)=>configured?emailSchema.parse(configured):hosted?null:local;
  const lbiEmail=operatorEmail(process.env.LBI_DEMO_EMAIL,"lbi@byoo.test");
  const adminEmail=operatorEmail(process.env.ADMIN_DEMO_EMAIL,"platform@byoo.test");
  if(lbiEmail && lbiEmail===adminEmail) throw new Error("Each operator role requires a separate email");
  async function operator(phone:string,email:string|null,role:string,name:string) {
    return tx.user.upsert({where:{phone},create:{phone,email,role,name,sector:"G-9"},update:{email}});
  }
  const lbi=await operator(hosted?"synthetic:lbi-01":"+923000000002",lbiEmail,"LBI_ADMIN","SYNTH-LBI-01");
  await operator(hosted?"synthetic:platform-01":"+923000000003",adminEmail,"PLATFORM_ADMIN","Synthetic platform operator");
  const users=await Promise.all([101,102].map(n=>{
    const phone=hosted?"synthetic:household-"+n:"+923000000"+n;
    const email=hosted?null:"household-"+n+"@byoo.test";
    return tx.user.upsert({where:{phone},create:{phone,email,name:"Synthetic household "+n,sector:"G-9"},update:{email}});
  }));
  const scenario=[
    ["G-9",0,38,"FORMING"],["G-9",1,34,"FORMING"],["G-9",2,20,"FORMING"],["G-9",3,35,"FORMING"],["G-9",4,12,"FORMING"],["G-9",5,18,"FORMING"],
    ["G-10",1,20,"FORMING"],["G-11",0,16,"FORMING"],["F-10",2,30,"FORMING"],["I-8",3,25,"FORMING"],["F-7",4,12,"FORMING"],["F-8",5,26,"FORMING"],["E-11",3,9,"FORMING"],["BLUE_AREA",2,12,"FORMING"],
    ["G-9",3,50,"THRESHOLD_MET"],["G-9",1,60,"LBI_APPROVED"],["G-9",4,40,"DISPATCHED_SIMULATED"],["G-9",5,40,"DELIVERED_AT_HUB"],["G-9",0,40,"COMPLETED"],
  ] as const;
  for(const [sector,index,quantity,status] of scenario){
    const [productId,,,,retail,wholesale,moq]=catalog[index];
    const key=[sector,productId,status].join(".");
    let pid=stableId(key);
    if(process.env.BYOO_REFRESH_DEMO_POOLS==="1" && status==="FORMING"){
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${sector+"/"+productId},0))`;
      // A FORMING row reserves this slot until the lifecycle worker expires it and refunds any holds.
      const occupied=await tx.pool.findFirst({where:{sector,productId,OR:[
        {status:"FORMING"},
        {status:"THRESHOLD_MET",expiresAt:{gt:new Date()}},
      ]},select:{id:true}});
      if(occupied) continue;
      pid=stableId(key+"."+new Date().toISOString().slice(0,10));
    }
    if(await tx.pool.findUnique({where:{id:pid}})) continue;
    const hub=sectors.find(s=>s.id===sector)!;
    const age=status==="FORMING"?6:16;
    const createdAt=new Date(Date.now()-hours(age)),expiresAt=new Date(createdAt.getTime()+hours(48));
    const isForming=status==="FORMING";
    const p=await tx.pool.create({data:{id:pid,creatorId:users[0].id,productId,sector,lat:hub.lat,lng:hub.lng,wholesale,retail,moq,quantity,createdAt,expiresAt,lastJoinAt:new Date(),checkoutDeadline:isForming?null:new Date(Date.now()+hours(5)),healthScore:null,status:status==="COMPLETED"?"DELIVERED_AT_HUB":status}});
    await audit(tx,p.id,null,"FORMING",{source:"synthetic-fixture"});
    if(!isForming) await audit(tx,p.id,null,"THRESHOLD_MET",{source:"synthetic-fixture"});
    const ownerRows=[];
    for(const [i,user] of users.entries()){
      const q=i===0?Math.floor(quantity/2):Math.ceil(quantity/2);
      const o=await tx.order.create({data:{userId:user.id,poolId:p.id,quantity:q,wholesale,retail,createdAt:new Date(createdAt.getTime()+hours(1+i))}});
      ownerRows.push(o);
      await audit(tx,p.id,user.id,"ORDER_PLEDGED",{orderId:o.id,quantity:q});
      if(!isForming) {
        await post(tx,o,"HOLD_SIMULATED",{CONSUMER:-total(o),CONSUMER_HOLD:total(o)},user.id);
        await tx.order.update({where:{id:o.id},data:{method:"JAZZCASH",mockRef:"JC-SBX-"+o.id,status:"ESCROW_HELD",escrowState:"HOLD_SIMULATED"}});
      }
    }
    if(isForming || status==="THRESHOLD_MET") continue;
    const dispatched=status!=="LBI_APPROVED";
    await tx.purchaseOrder.create({data:{poolId:p.id,supplierId:sup,quantity,confirmedAt:dispatched?new Date():null,vehicle:dispatched?"SYNTH-VEH-01":null,batch:dispatched?"SYNTH-BATCH-01":null}});
    await tx.stock.update({where:{supplierId_productId:{supplierId:sup,productId}},data:{available:{decrement:quantity}}});
    await audit(tx,p.id,lbi.id,"LBI_APPROVED",{source:"synthetic-fixture"});
    if(dispatched) await audit(tx,p.id,lbi.id,"DISPATCHED_SIMULATED",{source:"synthetic-fixture"});
    if(status==="DELIVERED_AT_HUB" || status==="COMPLETED"){
      await tx.inspection.create({data:{poolId:p.id,actorId:lbi.id,units:quantity,packagingIntact:true,quantityMatches:true,sealVerified:true}});
      await audit(tx,p.id,lbi.id,"DELIVERED_AT_HUB",{source:"synthetic-fixture"});
      for(const o of ownerRows) await tx.order.update({where:{id:o.id},data:status==="COMPLETED"?{status:"COLLECTED"}:{status:"READY_FOR_PICKUP",...newPass(o.id)}});
      if(status==="COMPLETED") await settle(tx,p,lbi.id,true);
    }
  }
}
