import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server";
import { emailSchema } from "./email-otp.js";
import { check } from "./http.js";
import { managedClient } from "./neon-password.js";

export async function verifiedGoogleIdentity(sessionCookie: string | undefined) {
  check(sessionCookie && /^[a-zA-Z0-9%_.+\/=-]{1,2048}$/.test(sessionCookie),
    401,"INVALID_GOOGLE_SESSION","Start Google sign-in again to continue.");
  const auth = managedClient(`${NEON_AUTH_SESSION_COOKIE_NAME}=${sessionCookie}`);
  const result = await auth.getSession({ query: { disableCookieCache: true } });
  const user = result.data?.user;
  const session = result.data?.session;
  const email = emailSchema.safeParse(user?.email);
  check(!result.error && user?.emailVerified === true && user.id && session?.id &&
    session.userId === user.id && email.success,
    401,"INVALID_GOOGLE_SESSION","A verified Google email is required.");
  const accounts = await auth.listAccounts();
  check(!accounts.error && accounts.data?.some(account => account.providerId === "google"),
    401,"INVALID_GOOGLE_SESSION","Start Google sign-in again to continue.");
  return {
    subject: user.id,
    email: email.data,
    name: user.name?.trim().slice(0,80) || null,
    sessionId: session.id,
    revoke: async () => { await auth.signOut().catch(() => undefined); },
  };
}
