import { createNeonAuth } from "@neon/auth/next/server";

export function googleAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const origin = process.env.NEON_AUTH_TRUSTED_ORIGIN;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (process.env.NEON_AUTH_GOOGLE_ENABLED !== "true" || !baseUrl || !origin || !secret || secret.length < 32) return null;
  return { origin, startUrl: new URL(`${baseUrl.replace(/\/+$/, "")}/sign-in/social/init`),
    auth: createNeonAuth({ baseUrl, cookies: { secret }, logLevel: "silent" }) };
}
