# Verification ledger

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

## Observed evidence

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
