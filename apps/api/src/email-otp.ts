import { randomInt } from "node:crypto";
import { z } from "zod";
import { check } from "./http.js";
import { signInEmail } from "./sign-in-email.js";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export function otpProvider() {
  if (process.env.OTP_PROVIDER === "resend") {
    check(process.env.RESEND_API_KEY && emailSchema.safeParse(process.env.BYOO_AUTH_FROM).success,
      503, "OTP_UNAVAILABLE", "Email verification is temporarily unavailable.");
    return "resend";
  }
  check(process.env.OTP_PROVIDER === "demo" && process.env.NODE_ENV !== "production",
    503, "OTP_UNAVAILABLE", "Email verification is temporarily unavailable.");
  return "demo";
}

export function issueCode(provider: ReturnType<typeof otpProvider>) {
  if (provider === "resend") return randomInt(1_000_000).toString().padStart(6, "0");
  const code = process.env.OTP_DEMO_CODE ?? "123456";
  check(/^\d{6}$/.test(code), 503, "OTP_UNAVAILABLE", "Email verification is temporarily unavailable.");
  return code;
}

export async function sendEmailCode(email: string, code: string, challengeId: string) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json", "Idempotency-Key": "byoo-login/" + challengeId,
    },
    body: JSON.stringify({
      from: "Byoo <" + process.env.BYOO_AUTH_FROM + ">", to: [email], ...signInEmail(code),
    }),
  }).catch(() => null);
  check(response?.ok, 503, "OTP_DELIVERY_UNAVAILABLE", "We couldn’t send the email. Please try again shortly.");
}
