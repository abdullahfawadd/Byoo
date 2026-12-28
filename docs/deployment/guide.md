# Development and deployment

## Local demonstration

Install Node 24 LTS, pnpm 11, Python 3.12 and uv. Set up PostgreSQL with PostGIS and Redis directly, or use the optional Compose configuration.

```sh
pnpm install --frozen-lockfile
```

### Run without Docker

PostgreSQL and Redis can run directly on the host, in WSL 2 on Windows, or at configured hosted endpoints. Byoo reads only `DATABASE_URL`, `DIRECT_DATABASE_URL` and `REDIS_URL`. Use a development database owned by your local app role and enable the PostGIS extension as the database owner or with the provider's extension controls. Set Redis to use a **noeviction** policy for BullMQ. The sample loopback ports are 55432 and 56379. Match your local services or change the URLs.

On Debian 13 or WSL 2 Debian, the distro packages are `postgresql-17`, `postgresql-17-postgis-3` and `redis-server`. Check the PostgreSQL connection with `SELECT PostGIS_Version();` and check Redis using `redis-cli -p 56379 ping` if you use the sample port. For hosted equivalents, use a direct connection for migration and a pooled database connection for the service.

For a dedicated Debian 13 development environment, run `sudo bash infrastructure/local/wsl-services.sh` from the repository. The helper starts a separate PostgreSQL cluster and a loopback Redis on the sample ports. It creates separate development, API test, and browser fixture databases, leaving existing PostgreSQL clusters and databases in place.

### Optional Compose setup

```sh
docker compose up -d --wait
```

### Provision a sector administrator

After migrations and catalog seeding, an authorized database operator can assign a new staff mailbox to a hub. Set `DATABASE_URL`, `LBI_EMAIL` and `LBI_SECTOR` in a private shell, then run `pnpm --filter @byoo/api db:provision-lbi`. Use the catalog sector ID, for example `E-11`. Clear the staff variables afterward. Keep staff addresses out of version control.

The command records an audit event and leaves the seeded G-9 operator intact. Repeating an identical assignment is safe. An unknown sector, existing customer or conflicting staff assignment stops the command. Staff sign in through Operations using their assigned email and the six-digit code. No password or invitation is generated.

### Apply migrations and start Byoo

Load the environment shown in `.env.example` into each process. For the API, place a copy at `apps/api/.env` or export the values before starting it. Use the root environment file for Compose. Keep deployed secrets in their hosting stores. Then run:

```sh
pnpm --filter @byoo/api db:migrate
pnpm --filter @byoo/api db:seed
pnpm --filter @byoo/api dev
```

Start independent processes in additional terminals:

```sh
cd ml
uv sync --locked
uv run --env-file ../.env --locked uvicorn service.main:app --port 8000
```

```sh
pnpm --filter @byoo/web dev
pnpm --filter @byoo/admin dev
pnpm --filter @byoo/mobile start
```

The API uses port 4000, inference 8000, consumer web 3000 and operations 3001. The two Next.js apps support `BYOO_API_URL` as their backend origin. Set `NEXT_PUBLIC_BYOO_SOCKET_URL` to the browser-accessible API origin for pool updates. Android emulator networking defaults to `http://10.0.2.2:4000`. Use the local LAN address or an approved HTTPS deployment for a physical phone. The local OTP simulator must be explicitly enabled and use the configured code. LBI and platform staff addresses come from `LBI_DEMO_EMAIL` and `ADMIN_DEMO_EMAIL`. Local defaults are lbi@byoo.test and platform@byoo.test. The seeded G-9 rice pool begins at 38 units. The two synthetic contributor accounts household-101@byoo.test and household-102@byoo.test each own 19 of those units. All three orders need checkout before approval.

### Android

Use Java 17, Android SDK matching Expo SDK 58, and Android API 29 or newer. For a locally installable debug binary, from `apps/mobile`:

```sh
pnpm exec expo prebuild --platform android
cd android
./gradlew :app:assembleDebug
```

On Windows use `gradlew.bat :app:assembleDebug`. Install the APK using `adb install -r app/build/outputs/apk/debug/app-debug.apk`. The debug variant uses a Metro server while developing. The debug APK is signed with a local debug key and is intended for emulator/development QA. The EAS preview profile produces an independent distributable APK.

Native Google map tiles require the Android-restricted `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` where applicable. Set `ANDROID_GOOGLE_SERVICES_FILE` to the Firebase Android configuration path during prebuild and configure `FIREBASE_SERVICE_ACCOUNT_JSON` on the API for direct FCM delivery. The app supports manual sector fallback and persistent in-app activity.

## Hosted services

1. Create an isolated Neon PostgreSQL database with PostGIS available. Provide a pooled `DATABASE_URL` for runtime and a direct connection for maintenance and migrations where supported. Use a least-privileged service role for runtime where possible.
2. Create an Upstash Redis endpoint that supports BullMQ commands and supports no-eviction behavior for job keys. Provide its TLS Redis URL through `REDIS_URL`.
3. Configure the Render API and private inference service from the deployment configuration. Use the same random `INTERNAL_API_TOKEN` on both. Run migrations before traffic. Keep the inference service private and supply its URL via `ML_URL`.
4. Create two Vercel projects connected to this monorepo with roots `apps/web` and `apps/admin`. Enable access to shared workspace packages at build time. Both use a server-only `BYOO_API_URL` pointing at the API. On the API, set `TRUSTED_ORIGINS` to the exact HTTPS web origins.
5. Configure email verification, administrative email assignments and Firebase before inviting hosted users. Run public deployment smoke checks against actual hosts and verify role-based access independently.

API readiness checks both the PostGIS extension and Redis. Inference readiness requires valid model metadata and a loadable classifier. API HTTP paths are under `/v1`. Mobile EAS preview uses the hosted HTTPS API URL configured at build time.

## Android GitHub releases

Link the Expo project and configure Android credentials for the EAS `preview` profile. Add `EXPO_TOKEN` to GitHub Actions secrets and `EAS_PROJECT_ID` to repository variables. Configure the same EAS project ID and public API URL in the preview build environment. The repository workflows assemble, validate and checksum the APK, retain run artifacts and publish a serialized latest release after successful gates. SemVer tags use independent assets.

The `byoo-review-vX.Y.Z` tag workflow builds an Android 10+ ARM64 APK with embedded JavaScript and the Android debug signing certificate. It requires the repository variable `EXPO_PUBLIC_API_URL` to point to a deployed HTTPS Byoo API and checks service identity, PostGIS, Redis, and catalog health before compiling. It publishes `Byoo-review.apk` to the tagged GitHub prerelease with its checksum, source commit and API origin. The connected app uses the packaged HTTPS endpoint automatically. EAS preview and production builds use the corresponding EAS environment and Android signing credentials.

Local Expo development can use the emulator host at `http://10.0.2.2:4000` or a local development `EXPO_PUBLIC_API_URL`. The released app uses HTTPS and protects saved sessions by binding them to that API origin. Simulator OTP is restricted to non-production API environments. Set `OTP_PROVIDER=resend`, a domain-scoped `RESEND_API_KEY`, and `BYOO_AUTH_FROM=signin@orbytelabs.tech` on the API. Configure the two authorized operator addresses separately. Each operator must verify possession of their mailbox. Never expose the sending key to either frontend.

## Backups and rollback

Take a database snapshot before applying a production migration. Verify the restore into an isolated database before a destructive rollback. Rolling back app code requires a compatible schema and model registry. For a data or schema incompatibility, prefer an explicit repair migration and reconcile the immutable ledger and audit log. Use Neon snapshots or a network-restricted `pg_dump` and test restore with `pg_restore`. Retain the prior image and immutable release assets. Run readiness and an authorized smoke test after provider rollback.

## Demonstration availability

Set `BYOO_REFRESH_DEMO_POOLS=1` only on the FYP environment. When the forming market is empty, the lifecycle worker checks every 15 minutes and creates a fresh synthetic cohort. It preserves expired pools and ledger history. Demo startup also checks for eligible pools.

## Managed email/password

Set NEON_AUTH_BASE_URL and NEON_AUTH_TRUSTED_ORIGIN on the API. Allow the exact public consumer HTTPS origin in the Neon Auth branch. Retain the Resend configuration for mailbox checks and apply the managed identity migration before serving traffic. Byoo sends credentials to the managed provider and stores a unique subject on the existing User row. Browser and Android clients continue to receive Byoo sessions.

For CLI synchronization, run neon login, neon link --project-id frosty-shadow-93272875 --branch production, then neon deploy. Generated local env files are ignored by Git.

## Google sign-in

Deploy the API with the managed identity and Stripe sandbox migrations before the market. On both services, configure the same Neon Auth branch URL in `NEON_AUTH_BASE_URL`, the exact consumer HTTPS origin without a trailing slash in `NEON_AUTH_TRUSTED_ORIGIN`, and explicitly set `NEON_AUTH_GOOGLE_ENABLED=true` only after configuring Google on that branch. Include the consumer origin in both API `TRUSTED_ORIGINS` and Neon Auth trusted origins. Set a separate random `NEON_AUTH_COOKIE_SECRET` of at least 32 characters on the market only. Keep all secrets out of the client.

Check `GET /v1/auth/google/status` with the consumer Origin and `GET /api/auth/google/start` on the market. Both must return enabled. This checks configuration, not a successful login. Use a dedicated consumer test account in a matching review environment. On web, sign in and reload to verify the session. On Android, set `EXPO_PUBLIC_MARKET_ORIGIN` and `EXPO_PUBLIC_API_URL` for the same environment, use Continue with Google from onboarding and confirm return to the profile or ready screen. Verify cancellation and the manual Open Byoo fallback. Never share callback URLs or session cookies.

## Stripe test environment

Apply the additive 202612130001 migration before deploying the new API. Configure STRIPE_TEST_KEY (restricted sandbox key), STRIPE_TEST_PUBLIC_KEY and STRIPE_TEST_WEBHOOK_SECRET on the API only. Subscribe the sandbox endpoint /v1/stripe/webhook on the API host to payment_intent.*, charge.refunded, refund.*, charge.dispute.* and transfer.*. Use the Stripe CLI with the sandbox profile and forward to http://localhost:4000/v1/stripe/webhook for local verification. Configure its own signing secret locally. Leave STRIPE_TEST_PKR_ENABLED false until test charges, currency support, signatures and refunds are verified. Byoo charges and refunds integer PKR paisa. The transfer adapter uses Stripe’s recorded gross balance transaction in PKR or USD. It rounds the supplier share to the nearest provider minor unit and applies the same basis to reversals. Other settlement currencies block release.

Use the supplier assigned to the purchase order. Provision Supplier.stripeAccount only after verifying the sandbox connected account belongs to that supplier. Never infer ownership from a matching email. The admin ledger supports manual sync, approved refunds and supplier transfer after local completion. Reconcile unknown results against provider records before retrying. Do not enable live keys. The platform is responsible for fees, disputes, reversals and negative balances. Transfer groups do not segregate funds.

## Android sign-in

Set EXPO_PUBLIC_MARKET_ORIGIN to the HTTPS consumer domain and EXPO_PUBLIC_API_URL to its corresponding hosted API. Configure Neon Google, trusted origins and callback allowed domains on the same branch as the password identity store. Enable the managed Email OTP plugin for password recovery. For signup verification, select Verify at Sign-up and Verification code in Neon and configure six digits. Configure Byoo Resend OTP for local mailbox challenges. Keep demo OTP disabled on hosted services. Use a native build with the byoo scheme. The browser exchanges its verified session for a 60-second code bound to an S256 verifier. No session token is sent through the deep link.

## Optional sandbox verification

On the sandbox API only, set STRIPE_TEST_PROBE_ACCOUNT to the platform account ID and STRIPE_TEST_PROBE_ID to a unique byoo-prefixed identifier such as `byoo-check-20261221`. The test-key guard, account comparison and a Redis claim limit execution. With STRIPE_TEST_FIXTURES=true the probe also creates Express test destinations for the two unlinked synthetic suppliers and verifies their metadata before saving. It never accepts terms or supplies identity data. Transfers require active capabilities.

One test PaymentIntent charges 50,000 paisa using a Stripe test payment method and requests a full refund. Inspect the sandbox for both results and check the corresponding signed payment_intent.succeeded event in StripeEvent before enabling test checkout. A failed refund must be reviewed against the original payment. Clear the probe settings after the check. Never use this switch on a live account.

For a transfer check set STRIPE_TEST_PROBE_DESTINATION to the active sandbox account mapped to SYNTH-SUPPLIER-01. The check transfers the supplier share of its own charge, requests a full reversal and requests the buyer refund even on transfer failure. Verify all three provider records before repeating. Clear the destination along with the other probe variables.
