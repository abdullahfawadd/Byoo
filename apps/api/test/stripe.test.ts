import test from "node:test";
import assert from "node:assert/strict";
import type Stripe from "stripe";
import { balanceShare,settlementBasis,paymentState,sandbox,webhook } from "../src/payments.js";
import { Fault } from "../src/http.js";

test("sandbox rejects missing and non-test configuration",()=>{
  delete process.env.STRIPE_TEST_KEY;
  assert.throws(sandbox,Fault);
  process.env.STRIPE_TEST_KEY="unsupported";
  assert.throws(sandbox,Fault);
});
test("Stripe webhook authenticates original bytes and rejects live events",async()=>{
  const secret="whsec_local_unit_test";
  process.env.STRIPE_TEST_WEBHOOK_SECRET=secret;
  process.env.STRIPE_TEST_KEY="sk_test_local_unit_test";
  const payload=JSON.stringify({id:"evt_test",type:"customer.created",livemode:false,data:{object:{id:"cus_test"}}});
  async function deliver(body:string,signed:string){
    const signature=sandbox().webhooks.generateTestHeaderString({payload:signed,secret});
    let status=0;
    await webhook({body:Buffer.from(body),header:()=>signature} as never,
      {sendStatus:(code:number)=>{status=code}} as never,()=>{});
    return status;
  }
  assert.equal(await deliver(payload,payload),200);
  await assert.rejects(deliver(payload+" ",payload),{code:"INVALID_SIGNATURE"});
  const live=payload.replace("false","true");
  await assert.rejects(deliver(live,live),{code:"LIVE_DISABLED"});
});
test("provider snapshots distinguish processing, failed, partial and disputed charges",()=>{
  const intent={status:"succeeded",amount:10000} as Stripe.PaymentIntent;
  const charge={captured:true,paid:true,amount_refunded:0} as Stripe.Charge;
  assert.equal(paymentState(intent,null),"reconcile");
  assert.equal(paymentState(intent,charge),"paid");
  assert.equal(paymentState(intent,{...charge,amount_refunded:500}),"partial_refund");
  assert.equal(paymentState(intent,{...charge,amount_refunded:10000}),"refunded");
  assert.equal(paymentState(intent,{...charge,disputed:true}),"disputed");
  assert.equal(paymentState({...intent,status:"processing"},null),"processing");
  assert.equal(paymentState({...intent,status:"requires_payment_method",last_payment_error:{} as Stripe.PaymentIntent.LastPaymentError},null),"failed");
});

test("Stripe balance allocation keeps paisa and provider units separate and reverses exactly",async()=>{
  assert.equal(balanceShare(44620,50000,181),162);
  assert.equal(balanceShare(44620,50000,50000),44620);
  assert.equal(balanceShare(0,50000,181),0);
  assert.throws(()=>balanceShare(50001,50000,181),Fault);
  assert.throws(()=>balanceShare(1.1,50000,181),Fault);
  const charge={id:"ch_test",livemode:false,paid:true,captured:true,disputed:false,
    currency:"pkr",amount:50000,amount_refunded:0,balance_transaction:{id:"txn",source:"ch_test",currency:"usd",amount:181}};
  const stripe={charges:{retrieve:async()=>charge}} as unknown as Stripe;
  const basis=await settlementBasis(stripe,"ch_test",50000);
  assert.equal(basis.currency,"usd");
  const first=basis.share(44620)-basis.share(22310);
  const last=basis.share(22310)-basis.share(0);
  assert.equal(first+last,162);
  charge.balance_transaction.source="other";
  await assert.rejects(settlementBasis(stripe,"ch_test",50000),Fault);
  charge.balance_transaction.source="ch_test";
  charge.livemode=true;
  await assert.rejects(settlementBasis(stripe,"ch_test",50000),Fault);
});
