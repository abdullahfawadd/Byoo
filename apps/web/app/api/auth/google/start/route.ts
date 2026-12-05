import { NextResponse } from "next/server";
import { googleAuth } from "../../../../../lib/google-auth";
import { safeNext } from "../../../../../lib/safe-next";

const headers = { "Cache-Control": "no-store" };

export function GET() {
  return NextResponse.json({ enabled: googleAuth() !== null }, { headers });
}

export async function POST(request: Request) {
  const config = googleAuth();
  if (!config) return new Response(null, { status: 404, headers });
  if (request.headers.get("origin") !== config.origin) return new Response(null, { status: 403, headers });
  const fields = await request.formData().catch(() => null);
  const next = safeNext(fields?.get("next"));
  const callback = new URL("/auth/callback/google", config.origin);
  callback.searchParams.set("next", next);
  const failure = new URL(callback);
  failure.searchParams.set("failed", "1");
  const signIn = new Request(request.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: config.origin },
    body: JSON.stringify({ provider: "google", callbackURL: callback.href, errorCallbackURL: failure.href }),
  });
  const response = await config.auth.handler().POST(signIn, { params: Promise.resolve({ path: ["sign-in", "social"] }) });
  const result: { url?: unknown } | null = await response.json().catch(() => null);
  const url = typeof result?.url === "string" ? result.url : "";
  const destination = URL.canParse(url) ? new URL(url) : null;
  const isProvider = !destination?.username && !destination?.password &&
    (destination?.origin === "https://accounts.google.com" ||
      (destination?.origin === config.startUrl.origin && destination.pathname === config.startUrl.pathname));
  if (!response.ok || !destination || !isProvider)
    return NextResponse.redirect(failure, { status: 303, headers });
  const redirect = NextResponse.redirect(destination, { status: 303, headers });
  for (const cookie of response.headers.getSetCookie()) redirect.headers.append("Set-Cookie", cookie);
  return redirect;
}
