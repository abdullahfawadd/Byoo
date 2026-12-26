<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/byoo-wordmark-dark.svg">
    <img src="apps/web/public/byoo-wordmark.svg" width="162" alt="Byoo">
  </picture>
</p>
<h1 align="center">Neighborhood buying pools for Islamabad</h1>
<p align="center">Households combine grocery orders to meet wholesale minimums and collect them at a local hub.</p>
<p align="center">
  <a href="https://byoo-market.vercel.app/">Explore the market</a> ·
  <a href="https://github.com/abdullahfawadd/Byoo/releases/download/byoo-latest/Byoo-latest.apk">Download Android APK</a> ·
  <a href="https://byoo-operations.vercel.app/">Staff sign-in</a>
</p>
<p align="center">
  <a href="https://github.com/abdullahfawadd/Byoo/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/abdullahfawadd/Byoo/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/abdullahfawadd/Byoo/actions/workflows/security.yml"><img alt="Security checks" src="https://github.com/abdullahfawadd/Byoo/actions/workflows/security.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/abdullahfawadd/Byoo/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/abdullahfawadd/Byoo?display_name=release&amp;color=27644b"></a>
</p>

## Try a pool

Open **Discover**, choose a neighborhood and compare the wholesale price with the retail benchmark. The pool page shows the quantity still needed, the deadline and a forecast of whether the group will reach its minimum. A pledge reserves units. Checkout opens when the group fills.

| Participant | What they do |
| --- | --- |
| Household | Pledge units, pay in the sandbox, show a pickup code and report an issue |
| Local buying intermediary (LBI) | Approve fully paid pools in an assigned sector, inspect shipments and verify collection |
| Platform administrator | Review disputes, inspect the ledger and submit eligible test transfers |

> **FYP2 demonstration** · Suppliers, dispatch and example participants are simulated. Stripe runs in sandbox mode only. Byoo demonstrates delayed supplier transfers. It provides no legal escrow, live payments or bank payouts.

The [Android release](https://github.com/abdullahfawadd/Byoo/releases/latest) includes the APK, checksum and build provenance. The standalone demo uses a debug signing certificate and connects to hosted services. The first request after inactivity can take longer while those services start.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    A[Android · Expo Router]
    W[Market · Next.js]
    O[Operations · Next.js]
  end
  A & W & O --> API[Express API]
  API --> Auth[Neon Auth]
  API --> DB[(PostgreSQL + PostGIS)]
  API --> Q[(Redis + BullMQ)]
  Q --> Jobs[Lifecycle and payment workers]
  Jobs --> DB
  Jobs --> ML[FastAPI · XGBoost]
  API --> ML
  API --> S[Stripe sandbox]
  S -->|Signed events| API
  Jobs -->|Reconcile| S
```

The API enforces roles, sector boundaries and order transitions. PostGIS finds nearby pools. Socket.IO publishes updates. The API and background workers use the same prediction service and ledger rules.

## Payment and collection

```mermaid
sequenceDiagram
  participant H as Household
  participant B as Byoo
  participant S as Stripe sandbox
  participant L as Hub
  participant P as Platform admin
  H->>B: Pledge units
  B-->>H: Minimum reached, checkout open
  H->>S: Confirm test payment
  S->>B: Signed payment event
  B->>B: Verify signature and enqueue event
  B-->>S: HTTP 200 after queue acceptance
  B->>S: Worker retrieves current payment state
  L->>B: Approve fully paid pool and record dispatch
  L->>B: Pass inspection and verify pickup codes
  B->>B: Check collections and disputes, allocate ledger shares
  P->>B: Submit eligible test transfer
  B->>S: Transfer supplier share
  opt Approved refund after transfer
    H->>B: Report a problem
    P->>B: Review and approve refund
    B->>S: Reverse applicable supplier share
    B->>S: Refund customer and verify result
  end
```

Amounts use integer paisa. A Rs 500 order includes a Rs 40 platform fee. The hub receives 3% of the Rs 460 subtotal, leaving Rs 446.20 for the supplier. A local allocation and a Stripe transfer have separate statuses. The transfer uses the original charge’s balance currency.

For a rehearsal, use a fresh pool where every participant can complete checkout. Use [Stripe sandbox test cards](https://docs.stripe.com/testing) only. Open **Payments** in Operations to check provider status. See the [API contract](docs/api/contract.md) for transition rules.

## Pool forecasts

The service estimates whether a pool will fill by its deadline. It considers the remaining units, recent joining pace, time left and nearby competing pools. The app shows explanatory factors and labels the rules-based fallback when inference is unavailable.

The [v3 dataset](data/synthetic/data_card.md) contains **14,000 synthetic pools** and 747,431 hourly observations of those pools. Each pool contributes one labeled example. The chronological split assigns 10,000 to training, 2,000 to validation and 2,000 to testing.

| Model | Holdout ROC-AUC | F1 | Brier score ↓ |
| --- | ---: | ---: | ---: |
| Logistic regression | 0.8854 | 0.7280 | 0.1318 |
| Random forest | 0.8826 | 0.7247 | 0.1329 |
| **XGBoost · serving model** | **0.8851** | **0.7302** | **0.1319** |

The serving model, `xgb-isb-v3`, scores 0.7572 ROC-AUC in the first six hours and 0.9210 later. Logistic regression is competitive. Real customer performance remains unmeasured. See the [evaluation](docs/ml/evaluation-v3.md) and [model metrics](ml/models/xgb-isb-v3/metrics.json).

## Local development

Use Node.js 24, pnpm 11, Python 3.12, uv, PostgreSQL with PostGIS and Redis with a no-eviction policy. Start with the [environment and deployment guide](docs/deployment/guide.md). Copy `.env.example` to an untracked `.env`, configure local services and load those values into the API process. Use a dedicated development database for seeding.

```sh
pnpm install --frozen-lockfile
pnpm --filter @byoo/api db:generate
pnpm --filter @byoo/api db:migrate
pnpm --filter @byoo/api db:seed
```

Run each service in a separate terminal from the repository root.

| Service | Command | Default port |
| --- | --- | ---: |
| [Inference](ml) | `cd ml && uv run --env-file ../.env --locked uvicorn service.main:app --port 8000` | 8000 |
| [API and workers](apps/api) | `pnpm --filter @byoo/api dev` | 4000 |
| [Market](apps/web) | `pnpm --filter @byoo/web dev` | 3000 |
| [Operations](apps/admin) | `pnpm --filter @byoo/admin dev` | 3001 |
| [Android](apps/mobile) | `pnpm --filter @byoo/mobile start` | 8081 |

## Verification

```sh
pnpm lint
pnpm typecheck
pnpm test
cd ml
uv run --locked pytest -q tests ../scripts/data-quality
```

For integration tests, configure an isolated PostGIS database ending in `_test` and dedicated Redis, then migrate and seed it before running `pnpm --filter @byoo/api test:integration` from the root. The [CI workflow](.github/workflows/ci.yml) also prepares a separate browser fixture, runs Chromium tests and validates the Android export.

[Architecture](docs/architecture/overview.md) · [Database model](docs/database/model.md) · [Security](docs/security/architecture.md) · [Google sign-in](docs/security/google-sign-in.md) · [Contributing](CONTRIBUTING.md) · [License](LICENSE)
