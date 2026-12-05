import test from "node:test";
import assert from "node:assert/strict";
import { signWalletFields, unknown, verifyReply, walletConfig, walletEndpoint, walletRequest, type WalletFields } from "../src/jazzcash-sandbox.js";

const config = {merchant:"unit-merchant",password:"unit-password",salt:"unit-salt",mobile:"03000000000",cnic:"000000"};
const env = {
  JAZZCASH_SANDBOX_ENABLED:"1", JAZZCASH_SANDBOX_MERCHANT_ID:config.merchant,
  JAZZCASH_SANDBOX_PASSWORD:config.password, JAZZCASH_SANDBOX_INTEGRITY_SALT:config.salt,
  JAZZCASH_SANDBOX_TEST_MOBILE:config.mobile,JAZZCASH_SANDBOX_TEST_CNIC_LAST6:config.cnic,
  JAZZCASH_SANDBOX_WALLET_URL:walletEndpoint,
};
test("sandbox requires explicit complete configuration and the pinned test endpoint",()=>{
  assert.deepEqual(walletConfig(env),config);
  for (const k of Object.keys(env)) assert.equal(walletConfig({...env,[k]:""}),undefined);
  for (const url of [walletEndpoint.replace("sandbox.",""),walletEndpoint+"?x=1",walletEndpoint.replace("https:","http:")])
    assert.equal(walletConfig({...env,JAZZCASH_SANDBOX_WALLET_URL:url}),undefined);
});
test("wallet HMAC canonicalizes populated fields by name and excludes the hash itself",()=>{
  const fields = {pp_OrderInfo:"A48cvE28",pp_MerchantID:"MER123",pp_Amount:"2995",pp_Empty:"",pp_SecureHash:"old"};
  assert.equal(signWalletFields(fields,"0F5DD14AE2"),"C7689CDA7474EB1ADCD343FD0C0B676BAD0BA66361CC46DB589BDB0DA4C1C867");
});
test("test request uses integer paisa, PKR and Pakistan-local timestamps",()=>{
  const q: WalletFields = walletRequest(config,"T1",422000,new Date("2026-11-30T22:15:00Z"),new Date("2026-11-30T22:30:00Z"));
  assert.equal(q.pp_Amount,"422000"); assert.equal(q.pp_TxnCurrency,"PKR"); assert.equal(q.pp_TxnRefNo,"T1");
  assert.equal(q.pp_TxnDateTime,"20261201031500"); assert.equal(q.pp_TxnExpiryDateTime,"20261201033000");
  assert.equal(q.pp_SecureHash,signWalletFields(q,config.salt));
});
test("only an authenticated, fully correlated wallet reply yields a known status",()=>{
  const fields = {pp_MerchantID:config.merchant,pp_TxnRefNo:"T1",pp_BillReference:"T1",pp_Amount:"422000",pp_TxnCurrency:"PKR",pp_ResponseCode:"000"};
  const sign = (f: WalletFields)=>({...f,pp_SecureHash:signWalletFields(f,config.salt)});
  const check = (f:unknown)=>verifyReply(f,config,"T1",422000);
  assert.deepEqual(check(sign(fields)),{status:"VERIFIED",providerCode:"000"});
  assert.equal(check(sign({...fields,pp_ResponseCode:"157"})).status,"PENDING");
  assert.equal(check(sign({...fields,pp_ResponseCode:"129"})).status,"DECLINED");
  assert.deepEqual(check(sign({...fields,pp_ResponseCode:"123"})),unknown);
  assert.deepEqual(check(fields),unknown);
  assert.deepEqual(check({...sign(fields),pp_ResponseCode:"129"}),unknown);
  for (const key of ["pp_MerchantID","pp_TxnRefNo","pp_BillReference","pp_Amount","pp_TxnCurrency"])
    assert.deepEqual(check(sign({...fields,[key]:"different"})),unknown);
});
