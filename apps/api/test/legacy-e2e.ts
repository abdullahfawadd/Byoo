import assert from "node:assert/strict";
import {db} from "../src/db.js";
import {post,total} from "../src/ledger.js";

const url=new URL(process.env.DATABASE_URL??"");
assert.ok(["localhost","127.0.0.1"].includes(url.hostname)&&["/byoo_e2e","/byoo_v3_e2e"].includes(url.pathname));
try{
  await db.$transaction(async tx=>{
    for(const id of process.argv.slice(2)){
      const order=await tx.order.findUniqueOrThrow({where:{id,status:"PLEDGED",payment:null}});
      await post(tx,order,"HOLD_SIMULATED",{CONSUMER:-total(order),CONSUMER_HOLD:total(order)},order.userId);
      await tx.order.update({where:{id},data:{method:"JAZZCASH",mockRef:"legacy-"+id,status:"ESCROW_HELD",escrowState:"HOLD_SIMULATED"}});
    }
  });
} finally {await db.$disconnect();}
