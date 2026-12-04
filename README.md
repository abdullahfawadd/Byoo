# Byoo

**Better buying, together.** Byoo is an Islamabad-based academic product for combining neighborhood orders to reach wholesale minimums. It models authorization, escrow, wholesale fulfillment, neighborhood collection and refunds in a simulated ledger.

[Open the consumer market](https://byoo-market.vercel.app/) · [Open operations](https://byoo-operations.vercel.app/) · [Download the Android APK](https://github.com/abdullahfawadd/Byoo/releases/download/byoo-latest/Byoo-latest.apk)

The Android demo includes its application bundle, uses the Android debug signing certificate and connects directly to the hosted API. Build provenance and checksums accompany the APK on [GitHub Releases](https://github.com/abdullahfawadd/Byoo/releases/tag/byoo-latest).

## Workspace

| Path | Purpose |
|---|---|
| `apps/mobile` | Expo Router Android client |
| `apps/web` | Next.js consumer explorer and account |
| `apps/admin` | Next.js platform and simulated LBI operations |
| `apps/api` | Express, Prisma, PostGIS, Redis jobs and WebSockets |
| `ml` | Simulation, training, evaluation and FastAPI inference |
| `data` | Synthetic lifecycle records and chronological splits |
| `packages` | Shared wire contracts and Electric Market design tokens |
| `docs` | v1.1 source references, v1.2, architecture and verification |

## Get started

Requirements are Node.js 24 LTS or supported 26 LTS, pnpm 11, Python 3.12, uv, PostgreSQL with PostGIS, and Redis. Run the databases directly or use Docker Compose. Android device QA also needs an SDK and emulator or USB-connected Android device.

```sh
pnpm install --frozen-lockfile
```

See [local setup with or without Docker](docs/deployment/guide.md). The [service contracts](docs/api/contract.md), [architecture](docs/architecture/overview.md) and [verification notes](docs/testing/status.md) describe the implemented interfaces and observed checks. The catalog and example participants are demonstrations. Money and fulfillment activities are simulated.

## Research data and account access

The [v2 data card](data/synthetic/data_card.md) describes 14,000 synthetic pools and their 758,427 hourly records. The [evaluation report](docs/ml/evaluation-v2.md) compares the three trained models on a chronological holdout.

Byoo supports email-code access and Neon-managed email/password enrollment. Mailbox proof protects first-time account linking. The server owns staff role assignment.
