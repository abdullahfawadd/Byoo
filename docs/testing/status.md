# Verification ledger

## V3 sandbox branch

Fresh WSL PostgreSQL 17 / PostGIS and Redis databases passed migration and all five API integration checks, including mobile verifier and replay checks plus duplicated and out-of-order events with controlled Stripe snapshots. These tests retain historical ledger fixtures. They do not exercise provider charges. The Playwright layout pass covered 25 route and viewport combinations without horizontal overflow, including the disconnected operations state. The two Playwright scenarios passed separately against production web builds and local services. The checkout test verifies disabled Stripe handling and continues with explicitly seeded historical records. All 25 unit tests passed. Native Android export is separate from APK verification.

### Illustrated Android candidate

The c156dd1 ARM64 review build passed workflow 49141124525. The downloaded APK matched the build SHA-256. All 11 illustration and 18 catalog WebP files matched their source bytes. This was a debug-signed review build before the 1.6.0 version bump. It is not a public release. The local Windows x86 build encountered a Ninja path-length error.

CI 49141624341 passed at bebe61c after the web icon import fix. The onboarding, sign-in and operations previews returned HTTP 200. Neon accepted Google sign-in initiation. Resend's delivery simulator reported delivery for a hosted sign-in code and a Neon SMTP test. Real mailbox verification, the OAuth return and provider checkout still need end-to-end validation.

## Prior releases

Status is based on executed tests in the development workspace. Evaluation on synthetic records and checks of hosted systems are recorded separately.

## Test design

| Layer | Method and expected evidence |
|---|---|
| Contracts and design | Node tests verify the Appendix D quote and paired contrast thresholds. |
| API unit | Test deterministic integer-paisa settlement, radius decision precedence and separation of login and collection codes. |
| API integration | Use a dedicated PostgreSQL/PostGIS database and Redis. Exercise spatial search, concurrent pledges, permissions, OTP attempts, idempotent checkout, inspection, collection, disputes, refunds, expiry and balance conservation. |
| Browser | Playwright launches both Next.js applications against the same seeded API. Cover the public explorer, responsive catalog, web sign-in, pledge, checkout, LBI approval and inspection, dispute and settlement. Mask collection codes in captured images. |
| Android | Typecheck and lint the native project, export an Android Metro bundle, assemble and install an APK where tooling permits, and test the permission flows on supported API levels. |
| ML | Use locked Python dependencies. Validate CSV/Parquet checksums, independent chronological splits, trained artifact compatibility, prediction, radius boundaries and synthetic holdout metric reproduction. |
| Release | Require CI quality gates for the exact SHA, Android signature and ZIP structure, build identity, SHA-256 and final assets before considering a build published. |

## Initial verification snapshot

| Check | Last confirmed result |
|---|---|
| Shared contracts and desktop contrast | 4 passing tests |
| Node API compile and finance tests | TypeScript passed; 3 unit tests passed |
| Local PostGIS and Redis | PostgreSQL 17/PostGIS 3.5 and Redis ran in Debian on WSL without Docker. Prisma applied all three migrations and seeded separate API, browser, and demonstration databases. |
| Python ML | 16 passing tests; 14,000 total, 10,000 training, 2,000 validation, 2,000 holdout. FastAPI readiness returned xgb-isb-v1. |
| Consumer web and operations web | Production bundles compiled and typechecked; integrated browser regression verification in progress |
| API lifecycle | Passed against local PostgreSQL/PostGIS and Redis, including concurrent pledges, OTP, checkout, inspection, handover, disputes, expiry, refunds and reconciliation. |
| Browser end-to-end | Landing, catalog, mobile viewport and synchronized explorer passed. The first full purchase run reached the platform dispute queue. The resolution selector and full flow are being rechecked. |
| Android | TypeScript and ESLint pass, 4 unit tests pass, and the Android Hermes bundle exports. Native APK assembly and launch are tracked separately. |
| Release logic and security | 6 release-script tests passed. The runtime dependency audit reported 0 high and 0 critical findings, with 1 moderate advisory. |
| Hosted deployment, EAS and GitHub release | No verified hosted deployment or release asset yet |

For local browser tests, use a fresh seeded demonstration database and an unused Redis database number. The purchasing scenario intentionally consumes a known G-9 rice opportunity. API database tests require a separate database with a name ending in `_test`. Never point either suite at production.


## December hosted verification

- Render served API readiness with Postgres and Redis up. The seed recovery regression passed on a dedicated PostGIS database. Database uniqueness is enforced while an expired pool awaits the lifecycle worker.
- Neon Better Auth created a real test identity, returned the same identity from the managed session, and accepted a subsequent password sign-in. Public web signup required mailbox proof. An isolated Byoo integration run verified the challenge, returning login, role restrictions and logout against the live managed identity provider.
- The deployed consumer site passed desktop and phone browser checks for the scroll sequence, reduced motion, product gallery, pool breakdown and guest onboarding. The API returned six catalog products and denied anonymous dashboard access through Vercel.
- Python ran 23 checks across modeling and data QA. The v2 inference service returned ready. Dataset reproducibility, temporal holdouts and measured scores are in the model report.
- Installed a checksum-verified Byoo 1.3.0 standalone APK on an Android emulator and opened the market from the welcome screen. The downloadable academic build uses the Android debug certificate.
- The package audit at commit 9f225b0 reported no known JavaScript runtime advisories. Scan results apply to the dependency versions and advisory data at execution time.

## Neutral interface and sandbox checks

- Chromium verified the white and graphite themes, estimate and discovery assets, and 18 images across all six product galleries. Tested the landing at widths of 320, 390, 768 and 1440 CSS pixels, including keyboard radius selection and reduced motion.
- Dedicated PostgreSQL/PostGIS and local Redis passed the full API integration suite and sandbox receipt subtest. The test uses controlled, signed vendor responses. A transaction with JazzCash test credentials remains unverified.
- Both shared palette contrast tests passed. The runtime dependency audit reported no known advisories after updating the three affected transitive dependencies.

[Hosted website](https://byoo-market.vercel.app/) · [Android releases](https://github.com/abdullahfawadd/Byoo/releases/tag/byoo-latest) · [Dataset release](https://github.com/abdullahfawadd/Byoo/releases/tag/dataset-islamabad-v2)

## December 10 storefront and collection regression

- Playwright passed both scenarios against dedicated local PostgreSQL/PostGIS and Redis services. The browser checks exercised responsive discovery, an existing pledge, checkout, LBI approval and dispatch, incomplete inspection, the ready notification, masked collection evidence, handover, disputes and simulated settlement.
- Expo's dependency check passed after aligning the Android dependencies with SDK 58. APK publication and device coverage are tracked separately from Metro export.
- Render served the API hardening commit `2cba07d`. The public readiness endpoint confirmed Postgres and Redis were up, the catalog responded, and the anonymous platform dashboard request returned HTTP 401.

## FYP2 and Android 1.7.0

Local checks on 21 December 2026 passed 23 Python model and data tests, 13 API unit tests and 11 mobile unit tests. TypeScript checks passed for the API, mobile and web apps. The mobile callback test covers persisted verifier recovery, mismatches and expiration. It does not exercise an interactive Google account. The database integration test uses a simulated Stripe client. Provider confirmation requires separate sandbox evidence.

On 22 December 2026, API type checking and all 14 API unit tests passed including provider currency rounding, mismatched charge sources and live-mode rejection. Stripe test mode previously confirmed a PKR 500 charge, matching signed payment success event and full refund. A linked transfer is a separate verification step.
