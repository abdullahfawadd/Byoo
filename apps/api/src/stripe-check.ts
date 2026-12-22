import { FEE, subtotalSplit } from "./ledger.js";
import { sandbox, settlementBasis } from "./payments.js";
import { db, redis } from "./db.js";

// Operator-triggered test only. No order, customer or ledger rows are created.
export async function verifySandbox(){
  const id=process.env.STRIPE_TEST_PROBE_ID;
  if(!id || !/^byoo-[a-z0-9-]{6,48}$/.test(id))return;
  const stripe=sandbox();
  const account=await stripe.accounts.retrieveCurrent();
  if(account.id!==process.env.STRIPE_TEST_PROBE_ACCOUNT)throw new Error("Sandbox account mismatch");
  if(!await redis.set("byoo:stripe:probe:"+id,"started","NX"))return;
  if(process.env.STRIPE_TEST_FIXTURES==="true"){
    try{
      for(const id of ["SYNTH-SUPPLIER-01","SYNTH-SUPPLIER-02"]){
        const supplier=await db.supplier.findUnique({where:{id}});
        if(!supplier || supplier.stripeAccount)continue;
        const created=await stripe.accounts.create({
          type:"express",country:"US",capabilities:{transfers:{requested:true}},
          metadata:{byoo_fixture:id}
        },{idempotencyKey:"byoo-sandbox-"+id});
        const verified=await stripe.accounts.retrieve(created.id);
        if(verified.metadata?.byoo_fixture!==id)throw new Error("Unexpected supplier account");
        await db.supplier.updateMany({where:{id,stripeAccount:null},data:{stripeAccount:verified.id}});
      }
    }catch(error){
      console.warn("Byoo sandbox fixtures failed",error instanceof Error ? error.name : "unknown");
    }
  }
  const payment=await stripe.paymentIntents.create({
    amount:50000,currency:"pkr",payment_method:"pm_card_visa",automatic_payment_methods:{enabled:true,allow_redirects:"never"},
    confirm:true,metadata:{byoo_check:id}
  },{idempotencyKey:id+"-charge"});
  if(payment.livemode || payment.status!=="succeeded")throw new Error("Sandbox capture incomplete");
  try{
    const destination=process.env.STRIPE_TEST_PROBE_DESTINATION;
    if(destination){
      const supplier=await db.supplier.findUnique({where:{id:"SYNTH-SUPPLIER-01"}});
      if(supplier?.stripeAccount!==destination || typeof payment.latest_charge!=="string")throw new Error("Check fixture");
      const account=await stripe.accounts.retrieve(destination);
      if(account.capabilities?.transfers!=="active")throw new Error("Transfers inactive");
      const charge=payment.latest_charge;
      const basis=await settlementBasis(stripe,charge,payment.amount);
      const supplierPaisa=subtotalSplit(payment.amount-FEE).supplier;
      const transfer=await stripe.transfers.create({
        amount:basis.share(supplierPaisa),currency:basis.currency,destination,source_transaction:charge,
        transfer_group:id,metadata:{byoo_check:id,supplierPaisa:String(supplierPaisa)}
      },{idempotencyKey:id+"-supplier"});
      const reversal=await stripe.transfers.createReversal(transfer.id,{amount:transfer.amount},
        {idempotencyKey:id+"-reverse"});
      console.info("Byoo sandbox transfer and reversal",transfer.currency,transfer.amount,reversal.amount);
    }
  }finally{
    const refund=await stripe.refunds.create({payment_intent:payment.id,metadata:{byoo_check:id}},
      {idempotencyKey:id+"-refund"});
    console.info("Byoo sandbox PKR check",payment.status,refund.status);
  }
}
