# Byoo architecture

Byoo combines nearby demand for a single essential product. The consumer Android and web surfaces share contracts, while operations run in a separately authorized administration application. Every monetary and fulfillment action is an academic simulation.

```mermaid
flowchart LR
  Buyer[Consumer] --> Android[Expo Android]
  Buyer --> Web[Next.js consumer]
  Operator[Platform administrator or simulated LBI] --> Admin[Next.js operations]
  Android --> API[Express API / Socket.IO]
  Web --> API
  Admin --> API
  API --> DB[(PostgreSQL and PostGIS)]
  API --> Redis[(Redis and BullMQ)]
  API --> AI[FastAPI inference]
  AI --> Artifacts[Versioned model artifacts]
  AI --> API
  API --> Verify[Configured phone verification]
  API --> FCM[Configured push delivery]
```

## Decision records

1. **One transactional authority.** The Express service owns state, geospatial eligibility, authorization, supplier allocation, cutoff times and the simulated ledger. FastAPI estimates viability and proposes a radius. The API validates fresh locked state before taking action.
2. **PostGIS geography.** Use the WGS-84 SRID 4326 geography type, a GiST index and spheroidal distance across approved Islamabad sectors. Consumers can select a sector when device location is unavailable.
3. **Exact money.** All wire values use PKR minor units. The 3% margin rounds to the nearest paisa with half ties rounded up. The supplier receives the wholesale residual. This deterministic split preserves the four-account invariant.
4. **Same-origin browser API.** Browser applications forward JSON requests from their own origin to the API. Session cookies are HttpOnly. Android explicitly obtains mobile tokens and keeps them in secure storage.
5. **Partner simulation.** Checkout methods identify the user-selected simulator only. Dispatch, hub inspection and settlement are internal records. This preserves the approved FYP boundary.
6. **Operational isolation.** Redis retries and transient broadcast complement persistent database activity records. Some notifications may be observed after reconnect and refetch. The model service cannot authorize any transaction.

```mermaid
stateDiagram-v2
  [*] --> FORMING
  FORMING --> THRESHOLD_MET: MOQ by cutoff
  THRESHOLD_MET --> FORMING: unpaid quantity removed
  FORMING --> CANCELLED_EXPIRED: cutoff and under MOQ
  FORMING --> CANCELLED_MAX_RADIUS_UNVIABLE: max radius, low probability or velocity
  THRESHOLD_MET --> CANCELLED_LBI_REJECTED: LBI rejection with reason
  THRESHOLD_MET --> LBI_APPROVED: authorized review and qualified supplier
  LBI_APPROVED --> DISPATCHED_SIMULATED: confirmation, then dispatch
  DISPATCHED_SIMULATED --> DELIVERED_AT_HUB: checklist passes
  DELIVERED_AT_HUB --> COMPLETED: handover and eligible settlement
```

## Persistence and failure handling

The schema and versioned Prisma SQL migrations are under `apps/api/prisma`. Financial mutations use explicit transactions, row locks and idempotency. Critical state changes and their audit records must commit together. Notification handlers can retry independently of a committed order or ledger entry.

For local development PostgreSQL/PostGIS and Redis can run directly, in Debian on WSL, or through Docker Compose. The API, inference service, and surfaces run as workspace processes. Hosting targets are Vercel for the browser surfaces, Render for the two services, Neon for PostgreSQL with PostGIS, and Upstash for Redis. Future distributed infrastructure and commercial integrations are beyond the FYP boundary.

## API components

```mermaid
flowchart LR
  Client[Mobile and web clients] --> HTTP[Express routes and request validation]
  HTTP --> Auth[Phone verification and sessions]
  HTTP --> Pool[Discovery and pool commands]
  HTTP --> Ops[LBI operations and platform analytics]
  Pool --> Ledger[Simulated ledger]
  Ops --> Ledger
  Pool --> DB[(PostGIS and relational state)]
  Ops --> DB
  Auth --> DB
  Auth --> Redis[(Redis)]
  Ledger --> DB
  DB --> Worker[BullMQ workers and outbox]
  Worker --> Inference[FastAPI model advisory]
  Worker --> Redis
  Redis --> Socket[Socket.IO progress updates]
  Socket --> Client
```

## Use cases

```mermaid
flowchart LR
  Consumer[Consumer] --> Discover["UC-01 Discover pools"]
  Consumer --> Join["UC-02 Pledge units"]
  Consumer --> Checkout["UC-03 Authorize simulated checkout"]
  Consumer --> Seed["UC-04 Initiate a pool"]
  LBI[Simulated LBI] --> Seed
  Scheduler[Lifecycle scheduler] --> Radius["UC-05 Evaluate radius"]
  Scheduler --> Expiry["UC-08 Apply expiry and refunds"]
  LBI --> Inspect["UC-06 Approve and inspect simulated orders"]
  Consumer --> Pickup["UC-07 Validate pickup pass"]
  LBI --> Pickup
  Admin[Platform administrator] --> Catalog["UC-09 Manage catalog"]
  Admin --> Roles["UC-10 Assign simulated LBI access"]
  Admin --> Analyze["UC-11 Review analytics and AI"]
  Admin --> Dispute["UC-12 Review and resolve disputes"]
  Consumer --> Dispute
```

See the [requirements traceability matrix](../requirements/Byoo-SRS-SDS-v1.2.md#requirements-traceability) and the [observed checks](../testing/status.md) for implementation status. The use cases represent the approved product scope.
