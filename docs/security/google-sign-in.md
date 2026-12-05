# Google sign-in

Byoo supports Google sign-in for consumer web accounts through Managed Better Auth. The Android app and the operations console continue to use their existing sign-in methods.

## Enable on production

1. Create a Google OAuth client of type **Web application** in the Google Cloud project that owns the Byoo consent screen. In Neon Console, open Better Auth for the production branch, select **OAuth providers**, and open Google. Register the exact Google redirect URI shown by Neon. It has the form `<NEON_AUTH_BASE_URL>/callback/google`.
2. Set the Google client ID and secret in the Neon provider settings. Confirm the provider type changed from shared to custom. Configure the Google app’s audience and publishing status for the users who should sign in. [Neon OAuth setup](https://neon.com/docs/auth/guides/setup-oauth)
3. Confirm the production consumer web origin is in the branch's trusted origin list. In the consumer Vercel project set `NEON_AUTH_BASE_URL`, `NEON_AUTH_TRUSTED_ORIGIN` to the exact public origin, and `NEON_AUTH_COOKIE_SECRET` to a cryptographically random secret of at least 32 characters. Set `NEON_AUTH_GOOGLE_ENABLED=true` on the consumer web and the Render API. The Render API already uses `NEON_AUTH_BASE_URL` and `NEON_AUTH_TRUSTED_ORIGIN` for password sign-in. Keep the Google client secret in Neon.
4. Redeploy the consumer web and API. Verify an authorized Google account can sign in, finish its Byoo profile, return to the requested page, and sign out. Verify an operations account is directed to email-code sign-in.

Keep `NEON_AUTH_GOOGLE_ENABLED` unset for public deployments until the branch has its own Google client. Neon's shared Google client is intended for team development and pre-production testing. [Neon production checklist](https://neon.com/docs/auth/production-checklist)

## Session exchange

The consumer site's same-origin `POST /api/auth/google/start` begins the fixed Google provider flow. The SDK verifies the returned OAuth challenge on `/auth/callback/google`. `POST /v1/auth/google/session` uses the upstream HTTP-only cookie to resolve the current Neon session and confirm an email-verified identity and a linked Google account. Byoo checks the browser origin, consumes the upstream session ID once through Redis, uses the existing account-linking transaction, and issues its own revocable consumer session. The API revokes the upstream session after the exchange. Role assignment stays in Byoo's database.
