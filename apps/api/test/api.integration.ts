import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app.js";
import { db,redis,hours } from "../src/db.js";
import { seed } from "../prisma/fixtures.js";
import { evaluate } from "../src/workers.js";
import { hmac } from "../src/auth.js";
import { nearbyCompetitors } from "../src/ai.js";
import { signWalletFields, walletEndpoint, type WalletFields } from "../src/jazzcash-sandbox.js";
import { enforceRateLimit } from "../src/rate-limit.js";

test("PostGIS, identity, concurrent pledges, held checkout, LBI, disputes, settlement and expiry", {timeout:120000},async(t)=>{
  assert.match(new URL(process.env.DATABASE_URL??"").pathname,/_test$/,"Run migrations and seed against a dedicated *_test database.");
  const server=createApp().listen(0,"127.0.0.1");await once(server,"listening");
  t.after(async()=>{await new Promise<void>(r=>server.close(()=>r()));await redis.quit();await db.$disconnect()});
  const origin="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/v1";
  await t.test("credentialed CORS only responds to configured origins", async st=>{
    const previous=process.env.TRUSTED_ORIGINS;
    process.env.TRUSTED_ORIGINS="https://byoo.example";
    st.after(()=>{
      if (previous === undefined) delete process.env.TRUSTED_ORIGINS;
      else process.env.TRUSTED_ORIGINS=previous;
    });
    const permitted=await fetch(origin+"/health",{method:"OPTIONS",headers:{Origin:"https://byoo.example"}});
    assert.equal(permitted.status,204);
    assert.equal(permitted.headers.get("Access-Control-Allow-Origin"),"https://byoo.example");
    assert.equal(permitted.headers.get("Access-Control-Allow-Credentials"),"true");
    assert.match(permitted.headers.get("Vary")??"",/Origin/);
    const unknown=await fetch(origin+"/health",{headers:{Origin:"https://different.example"}});
    assert.equal(unknown.status,403);
    assert.equal(unknown.headers.get("Access-Control-Allow-Credentials"),null);
    const uncredentialed=await fetch(origin+"/health");
    assert.equal(uncredentialed.status,200);
    assert.equal(uncredentialed.headers.get("Access-Control-Allow-Origin"),null);
    const catalog=await fetch(origin+"/catalog/products");
    assert.equal(catalog.status,200);
    assert.match(catalog.headers.get("RateLimit")??"",/"api"/);
  });
  await t.test("concurrent operations share an atomic, expiring rate-limit bucket", async ()=>{
    const subject=randomUUID();
    const headers = new Map<string,string>();
    const response = {setHeader:(key:string,value:string)=>headers.set(key,value)} as unknown as import("express").Response;
    const results=await Promise.allSettled(Array.from({length:4},()=>enforceRateLimit(response,"integration",subject,3,10)));
    assert.equal(results.filter(result=>result.status==="fulfilled").length,3);
    const limit=results.find(result=>result.status==="rejected");
    assert.equal(limit?.reason.status,429);
    assert.ok(Number(headers.get("Retry-After"))>0);
  });
  async function call(path:string,body?:object,token?:string,key?:string){
    const r=await fetch(origin+path,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...(key?{"Idempotency-Key":key}:{})},body:body?JSON.stringify(body):undefined});
    return {status:r.status,headers:r.headers,json:await r.json()};
  }
  async function otp(email:string,client="mobile"){
    const p=hmac(email);await redis.del("byoo:resend:"+p,"byoo:lock:"+p,"byoo:tries:"+p);
    const c=await call("/auth/request-otp",{email});assert.equal(c.status,200,JSON.stringify(c.json));
    const r=await call("/auth/verify-otp",{email,challengeId:c.json.challengeId,otp:process.env.OTP_DEMO_CODE??"123456",client});
    assert.equal(r.status,200,JSON.stringify(r.json));return r;
  }
  async function expect(path:string,body:object|undefined,token:string,code=200,key=randomUUID()){
    const r=await call(path,body,token,key);assert.equal(r.status,code,JSON.stringify(r.json));return r.json;
  }
  const u=await otp("household-001@byoo.test"),a=await otp(process.env.LBI_DEMO_EMAIL??"lbi@byoo.test"),g=await otp(process.env.ADMIN_DEMO_EMAIL??"platform@byoo.test");
  const member=await otp("household-108@byoo.test");
  const token=u.json.accessToken,lbi=a.json.accessToken,platform=g.json.accessToken,memberToken=member.json.accessToken;
  await expect("/auth/profile",{name:"Test consumer",sector:"G-9"},token);
  await expect("/auth/profile",{name:"Second test consumer",sector:"G-9"},memberToken);
  assert.equal((await call("/admin/ledger",undefined,token)).status,403);
  assert.equal((await call("/admin/ledger",undefined,lbi)).status,403);
  const browser=await otp("household-104@byoo.test","web");
  assert.equal(browser.json.accessToken,undefined);assert.match(browser.headers.get("set-cookie")??"",/HttpOnly/i);
  const late=await otp("household-105@byoo.test");const rotating=await call("/auth/refresh",{refreshToken:late.json.refreshToken});
  assert.equal(rotating.status,200);assert.equal((await call("/auth/refresh",{refreshToken:late.json.refreshToken})).status,401);
  await expect("/auth/logout",{},rotating.json.accessToken);
  assert.equal((await call("/auth/me",undefined,rotating.json.accessToken)).status,401);
  const badEmail="household-106@byoo.test";await redis.del("byoo:resend:"+hmac(badEmail),"byoo:lock:"+hmac(badEmail),"byoo:tries:"+hmac(badEmail));
  const ch=(await call("/auth/request-otp",{email:badEmail})).json.challengeId;
  for(const expected of [401,401,429])assert.equal((await call("/auth/verify-otp",{email:badEmail,otp:"999998",challengeId:ch})).status,expected);
  assert.equal((await call("/auth/request-otp",{email:badEmail})).status,429);
  const fixture=await db.product.findUniqueOrThrow({where:{id:"RICE-5KG"}});
  async function product(moq:number){
    const id="TEST-"+randomUUID();await db.product.create({data:{...fixture,id,sku:id,moq}});
    await db.stock.create({data:{supplierId:"SYNTH-SUPPLIER-01",productId:id,available:1000}});
    return id;
  }
  const newPool=async(moq:number,q=1)=>expect("/pools/seed",{sector:"G-9",productId:await product(moq),quantity:q,durationHours:48},token,201);
  const p=await newPool(3,2);
  const reference=await db.pool.findUniqueOrThrow({where:{id:p.id}});
  assert.equal(await nearbyCompetitors(reference.productId,reference.lat,reference.lng,p.id),0);
  assert.equal(await nearbyCompetitors(reference.productId,reference.lat+.01,reference.lng),1);
  assert.equal(await nearbyCompetitors(reference.productId,reference.lat+.2,reference.lng),0);
  const geo=await call("/pools/nearby?sector=G-9");assert.ok(geo.json.some((v:{id:string})=>v.id===p.id));
  assert.equal((await call("/pools/nearby?lat=999&lng=73")).status,400);
  assert.equal((await call("/pools/join",{poolId:p.id,quantity:1,lat:33.0,lng:72.0},token,randomUUID())).status,403);
  const first=(await call("/pools/mine",undefined,token)).json.find((o:{pool:{id:string}})=>o.pool.id===p.id);
  await expect("/escrow/checkout",{orderId:first.id,method:"JAZZCASH"},token,409);
  const duplicate=await call("/pools/join",{poolId:p.id,quantity:1},token,randomUUID());
  assert.equal(duplicate.json.error.code,"DUPLICATE_JOIN");
  const joins=await Promise.all(Array.from({length:8},()=>call("/pools/join",{poolId:p.id,quantity:1},memberToken,randomUUID())));
  assert.equal(joins.filter(j=>j.status===201).length,1,JSON.stringify(joins));
  for(const rejected of joins.filter(j=>j.status!==201)){
    assert.equal(rejected.status,409,JSON.stringify(rejected.json));
    assert.equal(rejected.json.error.code,"POOL_CLOSED");
  }
  assert.equal((await call("/pools/"+p.id)).json.currentQuantity,3);
  const last=joins.find(j=>j.status===201)!.json;
  await t.test("official sandbox reserves once, isolates receipts, and reconciles signed evidence",async st=>{
    const root="/escrow/jazzcash-sandbox";
    const env: Record<string,string> = {
      JAZZCASH_SANDBOX_ENABLED:"1",JAZZCASH_SANDBOX_MERCHANT_ID:"unit-merchant",JAZZCASH_SANDBOX_PASSWORD:"unit-password",
      JAZZCASH_SANDBOX_INTEGRITY_SALT:"unit-salt",JAZZCASH_SANDBOX_TEST_MOBILE:"03000000000",JAZZCASH_SANDBOX_TEST_CNIC_LAST6:"000000",
      JAZZCASH_SANDBOX_WALLET_URL:walletEndpoint,
    };
    const previous = Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
    st.after(()=>{for (const [k,v] of Object.entries(previous)) { if(v===undefined) delete process.env[k]; else process.env[k]=v; }});
    Object.assign(process.env,env,{JAZZCASH_SANDBOX_ENABLED:"0"});
    assert.deepEqual((await call(root+"/config")).json,{available:false});
    await expect(root+"/checkout",{orderId:first.id},token,503);
    process.env.JAZZCASH_SANDBOX_ENABLED="1";
    const original=globalThis.fetch;
    let submissions=0;
    let offline=false;
    let evidence: WalletFields={};
    st.mock.method(globalThis,"fetch",async(input:Parameters<typeof fetch>[0],init?:RequestInit)=>{
      if(String(input)!==walletEndpoint) return original(input,init);
      submissions++;
      const q:WalletFields=JSON.parse(String(init?.body));
      assert.equal(q.pp_SecureHash,signWalletFields(q,env.JAZZCASH_SANDBOX_INTEGRITY_SALT));
      const reply: WalletFields={pp_ResponseCode:"000"};
      for(const k of ["pp_TxnRefNo","pp_BillReference","pp_Amount","pp_MerchantID","pp_TxnCurrency"]) reply[k]=q[k];
      evidence={...reply,pp_SecureHash:signWalletFields(reply,env.JAZZCASH_SANDBOX_INTEGRITY_SALT)};
      if(offline) throw new Error("Test connection lost");
      return Response.json(evidence);
    });
    assert.deepEqual((await call(root+"/config")).json,{available:true});
    const order={orderId:first.id};
    await expect(root+"/checkout",order,"",401);
    await expect(root+"/checkout",order,lbi,403);
    await expect(root+"/checkout",order,memberToken,404);
    assert.equal((await call(root+"/checkout",order,token)).status,400);
    const sandboxKey=randomUUID();
    const replies=await Promise.all([expect(root+"/checkout",order,token,200,sandboxKey),expect(root+"/checkout",order,token,200,sandboxKey)]);
    assert.ok(replies.some(r=>r.status==="VERIFIED")); assert.equal(replies[0].reference,replies[1].reference);
    assert.equal((await expect(root+"/checkout",order,token)).status,"VERIFIED");
    await expect(root+"/checkout",{orderId:last.id},token,409,sandboxKey);
    await expect(root+"/orders/"+first.id,undefined,memberToken,404);
    assert.equal((await expect(root+"/orders/"+first.id,undefined,token)).status,"VERIFIED");
    assert.equal(submissions,1);
    assert.equal((await db.order.findUniqueOrThrow({where:{id:first.id}})).escrowState,"PENDING_CHECKOUT");
    assert.equal(await db.ledgerEntry.count({where:{orderId:first.id}}),0);
    offline=true;
    const uncertain=await expect(root+"/checkout",{orderId:last.id},memberToken);
    assert.equal(uncertain.status,"UNKNOWN");
    assert.deepEqual(await expect(root+"/checkout",{orderId:last.id},memberToken),uncertain);
    assert.equal(submissions,2);
    const reconcile={reference:uncertain.reference,response:evidence};
    await expect(root+"/reconcile",reconcile,memberToken,403);
    await expect(root+"/reconcile",{...reconcile,response:{...evidence,pp_Amount:"1"}},platform,422);
    assert.equal((await expect(root+"/reconcile",reconcile,platform)).status,"VERIFIED");
    assert.equal((await expect(root+"/reconcile",reconcile,platform)).status,"VERIFIED");
    assert.equal(await db.ledgerEntry.count({where:{orderId:last.id}}),0);
  });
  const key=randomUUID();const chk={orderId:first.id,method:"JAZZCASH"};
  const receipts=await Promise.all([call("/escrow/checkout",chk,token,key),call("/escrow/checkout",chk,token,key)]);
  assert.equal(receipts[0].status,200,JSON.stringify(receipts));assert.deepEqual(receipts[0].json,receipts[1].json);
  assert.equal(receipts[0].json.totalPayable,422000);
  await expect("/escrow/checkout",{...chk,method:"EASYPAISA"},token,409,key);
  await expect("/lbi/pools/"+p.id+"/approve",{},lbi,409);
  await expect("/escrow/checkout",{orderId:last.id,method:"EASYPAISA"},memberToken);
  const po=await expect("/lbi/pools/"+p.id+"/approve",{},lbi);
  await expect("/lbi/orders/"+po.id+"/confirm",{},lbi);await expect("/lbi/orders/"+po.id+"/dispatch",{},lbi);
  const inspect={fulfillmentId:po.id,packagingIntact:true,sealVerified:true,quantityMatches:true,inspectedUnits:3};
  await expect("/lbi/verify-hub-arrival",{...inspect,sealVerified:false},lbi,409);
  await expect("/lbi/verify-hub-arrival",inspect,lbi);
  await expect("/lbi/settle",{poolId:p.id},lbi,409);
  const dispute=await expect("/orders/"+first.id+"/dispute",{category:"QUANTITY_MISMATCH",description:"One simulated pack is missing."},token,201);
  for(const [o,owner] of [[first,token],[last,memberToken]]){
    const pass=await expect("/orders/"+o.id+"/handover",undefined,owner);
    await expect("/lbi/verify-handover",{orderId:o.id,code:pass.code},lbi);
    await expect("/orders/"+o.id+"/handover",undefined,owner,409);
  }
  assert.equal((await call("/pools/"+p.id)).json.status,"DELIVERED_AT_HUB");
  await expect("/admin/disputes/"+dispute.id+"/review",{notes:"Checked the synthetic order."},platform);
  const resolved=await expect("/admin/disputes/"+dispute.id+"/resolve",{notes:"Refund one pack.",resolution:"PARTIAL_REFUND",damagedQuantity:1},platform);
  assert.equal(resolved.refundAmount,209000);
  const summary=await expect("/lbi/settle",{poolId:p.id},lbi);assert.equal(summary.residual,0);assert.equal(summary.supplier+summary.lbi+summary.platform,summary.consumerHold);
  assert.equal((await call("/pools/"+p.id)).json.status,"COMPLETED");
  const timeout=await newPool(2);
  const joined=await expect("/pools/join",{poolId:timeout.id,quantity:1},memberToken,201);
  await expect("/escrow/checkout",{orderId:joined.id,method:"EASYPAISA"},memberToken);
  await db.pool.update({where:{id:timeout.id},data:{checkoutDeadline:new Date(Date.now()-1000)}});
  await evaluate(timeout.id);
  assert.equal((await call("/pools/"+timeout.id)).json.status,"FORMING");
  assert.equal((await call("/escrow/orders/"+joined.id,undefined,memberToken)).json.ledgerState,"HOLD_SIMULATED");
  // Use a fixture with an already elapsed lifetime to check full-fee expiry refunds.
  const expired=await db.pool.create({data:{productId:await product(4),creatorId:u.json.user.id,sector:"G-9",moq:4,quantity:1,lat:33.6875,lng:73.0357,wholesale:209000,retail:245000,createdAt:new Date(Date.now()-hours(50)),expiresAt:new Date(Date.now()-hours(2))}});
  const o=await db.order.create({data:{poolId:expired.id,userId:u.json.user.id,quantity:1,wholesale:209000,retail:245000}});
  const {hold}=await import("../src/ledger.js");await db.$transaction(tx=>hold(tx,o,"JAZZCASH",u.json.user.id));
  await evaluate(expired.id);const refunded=await expect("/escrow/orders/"+o.id,undefined,token);
  assert.equal(refunded.ledgerState,"REFUNDED_SIMULATED");assert.equal(refunded.refundedAmount,213000);
  assert.equal((await expect("/admin/ledger",undefined,platform)).totals.residual,0);
  // Render may restart after the wall-clock expiry but before the next lifecycle sweep.
  const stale=await db.pool.findFirstOrThrow({where:{status:"FORMING",sector:"G-9",productId:"RICE-5KG"}});
  const refresh=process.env.BYOO_REFRESH_DEMO_POOLS;
  try {
    process.env.BYOO_REFRESH_DEMO_POOLS="1";
    const rollback=new Error("Discard test fixtures");
    await assert.rejects(db.$transaction(async tx=>{
      await tx.pool.update({where:{id:stale.id},data:{status:"CANCELLED_EXPIRED"}});
      const {id:_id,...original}=stale;
      const expired=await tx.pool.create({data:{...original,createdAt:new Date(Date.now()-hours(51)),expiresAt:new Date(Date.now()-hours(3))}});
      await seed(tx);
      const occupying=await tx.pool.findMany({where:{sector:stale.sector,productId:stale.productId,status:"FORMING"},select:{id:true}});
      assert.deepEqual(occupying,[{id:expired.id}]);
      throw rollback;
    },{timeout:120000}),error=>error===rollback);
  } finally {
    if(refresh===undefined) delete process.env.BYOO_REFRESH_DEMO_POOLS;else process.env.BYOO_REFRESH_DEMO_POOLS=refresh;
  }
});
