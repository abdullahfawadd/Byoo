import test from "node:test";
import assert from "node:assert/strict";
import { estimateOrder } from "@byoo/contracts";
import { decision,features } from "../src/ai.js";
import { subtotalSplit,newPass,codeFor,validPass } from "../src/ledger.js";
import type { Order } from "../src/generated/prisma/client.js";
test("Appendix D uses one fee and integer-paisa settlement",()=>{
  assert.equal(estimateOrder(2,245000,209000).totalPayable,422000);
  assert.equal(estimateOrder(2,245000,209000).netSavings,68000);
  for(const wholesale of [1,11,209000,418000,10000000]){
    const {supplier,lbi}=subtotalSplit(wholesale);
    assert.equal(supplier+lbi,wholesale);assert.equal(lbi,Math.round(wholesale*.03));
  }
});
test("expiry precedes ML and unconditional maximum radius rejection",()=>{
  const f={remainingMin:0,currentRadiusKm:10,joinVelocity:.01,fillRatio:.4,sectorDensity:"LOW"} as ReturnType<typeof features>;
  assert.equal(decision(f,.01).action,"CANCELLED_EXPIRED");
  assert.equal(decision({...f,remainingMin:180},.8).action,"CANCELLED_MAX_RADIUS_UNVIABLE");
  assert.deepEqual(decision({...f,remainingMin:120,currentRadiusKm:9.5},.35),{action:"RADIUS_EXPANDED",step:.5});
  assert.deepEqual(decision({...f,remainingMin:120,currentRadiusKm:3},.85),{action:"HOLD",step:0});
  assert.equal(decision({...f,remainingMin:90,currentRadiusKm:3},.64).step,2);
  assert.equal(decision({...f,remainingMin:90,currentRadiusKm:3,fillRatio:.7},.64).step,1);
});
test("handover proof is bound to an order and is separate from the login OTP",()=>{
  const id="order-a",pass=newPass(id);
  const code=codeFor(id,pass.handoverSalt);
  assert.match(code,/^\d{4}$/);
  assert.ok(validPass({...pass} as Order,code));
  assert.equal(validPass({...pass} as Order,code==="0000"?"0001":"0000"),false);
});
