import { NextResponse, type NextRequest } from "next/server";
import { googleAuth } from "./lib/google-auth";

export function proxy(request: NextRequest) {
  const config = googleAuth();
  if (!config) return NextResponse.redirect(new URL("/sign-in", request.url));
  return config.auth.middleware({ loginUrl: "/sign-in" })(request);
}

export const config = { matcher: "/auth/callback/google" };
