import { createHmac, timingSafeEqual } from "node:crypto";

export const walletEndpoint = "https://sandbox.jazzcash.com.pk/ApplicationAPI/API/2.0/Purchase/DoMWalletTransaction";
export type WalletConfig = { merchant: string; password: string; salt: string; mobile: string; cnic: string };
export type WalletFields = Record<string, string>;
export type Outcome = {status: "VERIFIED" | "DECLINED" | "PENDING" | "UNKNOWN"; providerCode: string | null};
export const unknown: Outcome = {status: "UNKNOWN", providerCode: null};

export function walletConfig(env: NodeJS.ProcessEnv = process.env): WalletConfig | undefined {
  const merchant = env.JAZZCASH_SANDBOX_MERCHANT_ID;
  const password = env.JAZZCASH_SANDBOX_PASSWORD;
  const salt = env.JAZZCASH_SANDBOX_INTEGRITY_SALT;
  const mobile = env.JAZZCASH_SANDBOX_TEST_MOBILE;
  const cnic = env.JAZZCASH_SANDBOX_TEST_CNIC_LAST6;
  if (env.JAZZCASH_SANDBOX_ENABLED !== "1" || env.JAZZCASH_SANDBOX_WALLET_URL !== walletEndpoint ||
      !merchant || !password || !salt || !mobile || !cnic ||
      ![merchant,password,salt].every(v => /^[!-~]{1,128}$/.test(v) && !v.includes("&")) ||
      !/^03\d{9}$/.test(mobile) || !/^\d{6}$/.test(cnic)) return undefined;
  return {merchant, password, salt, mobile, cnic};
}

export function signWalletFields(fields: WalletFields, salt: string) {
  const keys = Object.keys(fields).filter(k => k.startsWith("pp") && k !== "pp_SecureHash" && fields[k] !== "").sort();
  return createHmac("sha256", salt).update([salt, ...keys.map(k => fields[k])].join("&")).digest("hex").toUpperCase();
}

// Pakistan Standard Time is UTC+5 year round.
function walletDate(date: Date) {
  return new Date(date.getTime() + 5 * 3_600_000).toISOString().slice(0,19).replace(/\D/g,"");
}
export function walletRequest(config: WalletConfig, reference: string, amount: number, now: Date, expiry: Date) {
  const fields: WalletFields = {
    pp_Amount: String(amount), pp_BillReference: reference,
    pp_CNIC: config.cnic, pp_Description: "Byoo sandbox order", pp_Language: "EN",
    pp_MerchantID: config.merchant, pp_MobileNumber: config.mobile, pp_Password: config.password,
    pp_TxnCurrency: "PKR", pp_TxnDateTime: walletDate(now), pp_TxnExpiryDateTime: walletDate(expiry),
    pp_TxnRefNo: reference,
  };
  return {...fields, pp_SecureHash: signWalletFields(fields, config.salt)};
}

export function verifyReply(value: unknown, config: WalletConfig, reference: string, amount: number): Outcome {
  if (!value || typeof value !== "object" || Array.isArray(value)) return unknown;
  const fields: WalletFields = {};
  for (const [key, v] of Object.entries(value)) {
    if (!key.startsWith("pp")) continue;
    if (v === null) continue;
    if (typeof v !== "string" || v.includes("&")) return unknown;
    fields[key] = v;
  }
  const signature = fields.pp_SecureHash;
  if (!signature || !/^[a-f\d]{64}$/i.test(signature) ||
      !timingSafeEqual(Buffer.from(signature,"hex"),Buffer.from(signWalletFields(fields,config.salt),"hex")) ||
      fields.pp_MerchantID !== config.merchant || fields.pp_TxnRefNo !== reference ||
      fields.pp_BillReference !== reference || fields.pp_Amount !== String(amount) ||
      fields.pp_TxnCurrency !== "PKR") return unknown;
  const code = fields.pp_ResponseCode;
  if (code === "000") return {status:"VERIFIED", providerCode:code};
  if (code === "157") return {status:"PENDING", providerCode:code};
  if (code === "129") return {status:"DECLINED", providerCode:code};
  return unknown;
}

export async function submitWallet(config: WalletConfig, reference: string, amount: number, expiry: Date): Promise<Outcome> {
  try {
    const response = await fetch(walletEndpoint, {
      method:"POST", headers:{"Content-Type":"application/json",Accept:"application/json"},
      body: JSON.stringify(walletRequest(config,reference,amount,new Date(),expiry)),
      redirect:"error", signal:AbortSignal.timeout(15000),
    });
    if (!response.ok || !response.body) { await response.body?.cancel(); return unknown; }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 32768) { await reader.cancel(); return unknown; }
      chunks.push(value);
    }
    return verifyReply(JSON.parse(Buffer.concat(chunks).toString("utf8")),config,reference,amount);
  } catch {
    // An interrupted connection may have reached the wallet. Never repeat the debit automatically.
    return unknown;
  }
}
