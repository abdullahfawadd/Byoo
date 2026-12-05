# Byoo Software Requirements and Design Specification

Version 1.2 · 23 November 2026
Geo-radius demand aggregation, collective wholesale purchasing and FinTech simulation

## Revision history

| Version | Date | Summary |
|---|---|---|
| 1.1 | 22 October 2026 | Initial combined SRS/SDS aligned with the approved FYP-I scope. Original author, committee, diagram and submission details remain in the preserved baseline. |
| 1.2 | 23 November 2026 | Electric Market identity, adaptive onboarding and platform split. Adds reproducible synthetic models, explicit interface and test criteria, and Android distribution specifications. |

The approved FYP-I scope and SRS/SDS 1.1 remain referenced in `docs/source`. This revision adds and modifies the sections described below. BR-01 through BR-10 and the original FR and UC identifiers remain in effect. Implementation evidence follows `docs/testing/status.md`. Labels in the original manuscript concerning past prototypes do not establish current functionality.

## Product scope

Households in Islamabad combine demand for one SKU at a time to reach a supplier minimum order quantity (MOQ). The consumer discovers a neighborhood pool, receives a locked price and pledges units. After collective checkout, simulated LBI operators review supplier stock, confirm dispatch and inspect the neighborhood hub order. A four-digit single-use code confirms collection before any eligible settlement. All transfers and fulfillment are internal simulations.

Primary demo sectors are G-9, G-10, G-11, F-10 and I-8. Secondary demo sectors are F-7, F-8, E-11 and Blue Area. Centers are illustrative coordinates. Seeded participants and pool lifecycle examples are synthetic. Of the 14,000 lifecycle records, 10,000 are used for training. Operational demo orders are stored separately.

The eight baseline modules remain geospatial discovery and joining, lifecycle tracking and notifications, escrow checkout, map explorer and catalog, AI pooling, LBI approval and simulated order management, activity and analytics, and disputes and defects.

### FYP boundary

The academic MVP simulates payments, custody and supplier orders. Live financial services, real supplier purchasing, courier delivery and national expansion are outside its scope. Kafka, Kubernetes, ECS and dedicated API gateways are future architecture options.

## Business rules retained

| ID | Rule |
|---|---|
| BR-01 | Spheroidal spatial eligibility within current WGS-84 geography radius. Start at 2.5 km; use approved +0.5/+1.0/+2.0 km steps and cap at 10 km. |
| BR-02 | One Rs 40 fee per order. Wholesale subtotal is quantity times wholesale price. Payable is subtotal plus fee. Gross savings is retail minus wholesale subtotal. Net savings is retail minus payable. |
| BR-03 | Joining creates a pledge and pending checkout. A six-hour checkout window opens at MOQ, capped at pool expiry. Deduct unpaid timed-out quantities and revert to forming if needed. Preserve authorized holds for another eligible cycle. |
| BR-04 | Cancellation for expiry, maximum-radius unviability, or LBI rejection refunds the entire authorized hold including the platform fee. Unpaid cancellations move zero funds. |
| BR-05 | Honor MOQ recorded by effective cutoff, then check expiry, then max-radius unviability at any remaining time. Cancel at 10 km if probability <0.35 or joining velocity <0.15. Consider expansion in the final 120 minutes for 0.35 ≤ p < 0.85. |
| BR-06 | Release only after complete inspection, verified collection and no open dispute, under an authorized settlement. |
| BR-07 | Login uses a six-digit OTP, 120-second lifetime, three tries and 15-minute lockout. Hub handover generates a distinct four-digit single-use pass only after inspection. |
| BR-08 | A pool locks one SKU, MOQ and wholesale price at publication. Initial lifetime is 48–72 hours with a 72-hour hard cutoff. |
| BR-09 | Balance supplier residual, 3% rounded LBI margin and Rs 40 platform fee against each hold. All arithmetic and persistence use integer paisa. |
| BR-10 | Full dispute refund includes the flat fee. Partial damaged-unit refund is proportional to the wholesale amount with the supplier/LBI split. |

Expansion steps follow Algorithm 5.2. Below 50% fill and LOW density, select 2 km. Otherwise below 75%, select 1 km. In all remaining eligible cases, select 0.5 km. Cap expiration extension of up to four hours at creation plus 72 hours. Any advisory AI output is evaluated against the locked pool row.

Algorithm 5.4 considers active offers with sufficient stock and ranks by 1.5 × spheroidal depot distance in kilometers plus 20 × (5 − SLA rating). An empty candidate set returns NO_ELIGIBLE_SUPPLIER and records an audit event. A supplier order is an internal simulation.

| Appendix D SKU | Pack | Retail Rs | Wholesale Rs | MOQ |
|---|---|---:|---:|---:|
| Super Kernel Basmati Rice | 5 kg | 2450 | 2090 | 40 |
| Chakki / Fine Wheat Atta | 10 kg | 1900 | 1680 | 60 |
| Pure Cooking Oil | 5 L | 3800 | 3380 | 50 |
| Premium Danedar Black Tea | 900 g | 1650 | 1430 | 50 |
| Dalda / Habib Banaspati Ghee | 5 kg | 2950 | 2350 | 40 |
| Chana Daal | 5 kg | 1650 | 1320 | 40 |

## v1.1 to v1.2 comparison

| Area | 1.1 | 1.2 |
|---|---|---|
| Brand | Emerald and apricot baseline | Electric Market indigo, coral contribution, citrus achievement, custom interlocking mark |
| Typography | Original prototype fonts | Locally bundled Sora, Inter and DM Mono |
| Onboarding | Original nine-step introduction | Progressive education, save/resume, returning and guest routes, contextual location and push permissions |
| Web footprint | Prototype web explorer and operations views | Consumer and operations Next.js surfaces with distinct layouts and API-enforced roles |
| Deployment | Baseline deployment and future enterprise discussion | Node API and FastAPI on portable services, PostGIS and Redis, Vercel browser apps, GitHub Actions and EAS APK |
| AI evaluation | Synthetic reference values and methodology | Seeded simulator, immutable chronological split, three trained models, calibration, checksums, feature compatibility and monitored predictions |
| Accessibility | Baseline general usability requirements | WCAG 2.2 AA target, contrasting token pair checks, focus, keyboard, semantics, reduced motion and Android text/permission verification |
| Test evidence | Existing prototype assertions | Separately recorded executed tests, visual captures and release/deployment verification |

## Interface design

Sora 700 headlines and Sora 600 secondary headings. Inter 400 body, 500–600 controls, 700 emphasis. Use DM Mono for transaction identifiers and table amounts. Use 44 dp/CSS px targets where practical. Label pool status with text, announce errors and updates, preserve focus, and honor reduced motion. Surface live API errors and empty content. Local fonts keep the interface independent of third-party font requests.

| Token | Light | Dark |
|---|---|---|
| Primary | #5144E8 | #A69CFF |
| Deep indigo / primary emphasis | #3C32C2 | #BEB7FF |
| Lavender surface | #EFEDFF | #252242 |
| Background | #F7F7F4 | #10111A |
| Surface | #FFFFFF | #1B1D29 |
| Elevated | #F0F1F5 | #242738 |
| Text | #171821 | #F4F3F0 |
| Secondary | #686B79 | #A5A7B7 |
| Border | #E6E7ED | #323448 |
| Contribution | #FF725E | #FF9586 |
| Savings / attainment | #D9F36A | #E0F67C |
| Success / warning / error / info | #187A58 / #A86216 / #BC3549 / #2769C9 | #68DBB2 / #F8C27C / #FF9DB1 / #8BBAFF |

### Consumer and operations workflows

Android uses Discover, My Pools, Activity and Profile. Keep sector choice and pool navigation while changing tabs. Discover supports nearby list, map and sector selection. Product details show the 40-cell demand matrix, remaining units, quote and hub. Checkout repeats the line-item economics, shows mock protection and identifies the simulation provider. The tracker displays recorded timestamps and releases the consumer's code after hub inspection. Activity and transaction history have unread and ledger statuses. Settings includes profile, preferences, privacy, help and sign-out.

Web uses an editorial landing page, responsive list-and-map explorer, catalog and account workspace. Administration is a distinct operations interface with role-appropriate navigation, review controls, checklists, ledger, audit, disputes, analytics and model monitoring. Do not fabricate timestamps, performance, stock, consumer activity or supplier availability.

### Adaptive onboarding

Start with the brand mark and welcome. Optional chapters cover the household price problem, interactive 40-dot group contribution, Appendix D calculator, joining, protected mock checkout and neighborhood collection. Shopping preferences may be skipped. Choose an Islamabad sector or opt into location. Guests can browse immediately; joining and creating resume authentication after email OTP and minimal profile. Returning users bypass education. A resumed route remembers progress. Push permission is requested around an action where it becomes relevant. Record milestone names and app session identifiers without OTPs or unnecessary personal details. Web uses compact progressive guidance and contextual auth.

## System design and testing

[Architecture and state machine](../architecture/overview.md) · [REST and WebSocket contract](../api/contract.md) · [Security controls](../security/architecture.md) · [Deployment guide](../deployment/guide.md) · [Executed test evidence](../testing/status.md)

The use case diagram links consumer discovery (UC-01), join (UC-02), checkout (UC-03), initiation (UC-04), collection (UC-07) and disputes (UC-12). The scheduler performs radius/expiry evaluation (UC-05/08). Simulated LBI performs inspection and fulfillment (UC-06). Platform administrators manage catalog, LBI access, analytics and disputes (UC-09–12).

## Dataset and evaluation

The approved FYP-I scope (Module 5, printed p. 9) requires 14,000 synthetic pool lifecycle records under FE-4. FE-1 assigns 10,000 records to XGBoost training. SRS/SDS v1.1 (§5.1, p. 98) allocates the other 4,000 equally between validation and holdout testing.

Generate independent synthetic trajectories with seed 42 and record one pre-outcome snapshot per trajectory. Derive each label from whether the pool reached MOQ by the cutoff. Split chronologically into 10,000 training, 2,000 validation and 2,000 holdout records. Fit preprocessing on training data, select hyperparameters and thresholds using validation, and score the frozen models on holdout. Record ROC-AUC, average precision, precision, recall, F1, accuracy, confusion matrices, Brier scores, calibration and diagnostic importance.

Use predictions as advisory signals. The API distinguishes startup and downtime fallback, logs the observed policy inputs and stores decisions and eventual outcomes independently of training. Sector density and SKU demand are scenario assumptions. Held-out scores measure performance on the simulated distribution.

[Data card](../../data/synthetic/data_card.md) · [Feature dictionary](../../data/synthetic/data_dictionary.md) · [Training and inference](../../ml/README.md)

## Requirements traceability

The Test column names intended evidence. Refer to the executed test ledger for run results and known gaps.

| Requirement | Responsibility | Use case | Screen | API under /v1 | Service | Database | Test |
|---|---|---|---|---|---|---|---|
| FR-01 | Geospatial pool discovery | UC-01 | Discover | GET /pools/nearby | consumer + PostGIS | Sector, Pool | API integration, browser explorer |
| FR-02 | Pool detail and savings | UC-02 | Pool detail | GET /pools/:id | views + quote | Pool, Product, Hub | Appendix D unit tests, browser purchase |
| FR-03 | Web map-based pool explorer | UC-01 | Web explorer | GET /pools/nearby | web Leaflet + consumer | Pool | browser map sync and responsive layout |
| FR-04 | Category and SKU filtering | UC-01 | Catalog, Discover | GET /catalog/products | consumer | Category, Product | browser catalog |
| FR-05 | Registration via email OTP (approved change) | UC-01 | Sign-in | POST /auth/request-otp, /auth/verify-otp | auth + OTP provider | User, Session, Redis challenge | API integration, browser registration |
| FR-06 | Profile and sector association | UC-01 | Onboarding, Profile | POST /auth/profile | auth | User, Sector | API integration, browser registration |
| FR-07 | Pool initiation | UC-04 | Start a pool | POST /pools/seed | consumer | Pool, Order, Product | API integration |
| FR-08 | Atomic progress aggregation | UC-02 | Pledge and pool progress | POST /pools/join | consumer + transactional row lock | Pool, Order, Idempotency | API concurrent join, browser purchase |
| FR-09 | Expiry countdown synchronization | UC-02, UC-08 | Discovery, Tracker | GET /pools/:id/tracker + pool:update | workers, Redis, Socket.IO | Pool, Audit | expiry API plus browser timeline |
| FR-10 | Escrow checkout and authorization | UC-03 | Checkout | POST /escrow/checkout | ledger | Order, LedgerEntry | API integration, browser purchase |
| FR-11 | Adaptive radius | UC-05 | AI monitoring, Tracker | POST /ai/optimize-radius | workers + FastAPI | Pool, AiDecision | ML boundary tests, API lifecycle |
| FR-12 | Expiry and hold reversal | UC-08 | Tracker, Transactions | GET /escrow/orders/:id | workers + ledger | Pool, Order, LedgerEntry | API expiry test |
| FR-13 | LBI approval and supplier allocation | UC-06 | Approval queue | POST /lbi/pools/:id/approve | fulfillment | Pool, Stock, Fulfillment | API integration, browser operations |
| FR-14 | Confirmation and dispatch | UC-06 | Fulfillment | POST /lbi/orders/:id/confirm, /dispatch | fulfillment | Fulfillment, Pool | API integration, browser operations |
| FR-15 | Milestone notifications | UC-06, UC-07 | Activity | GET /notifications | workers, Redis, FCM | Notification, DeviceToken | API/browser persistence, configured device validation pending |
| FR-16 | Hub inspection checklist | UC-06 | Fulfillment | POST /lbi/verify-hub-arrival | fulfillment | Fulfillment, Pool, Handover | API integration, browser operations |
| FR-17 | One-time hub code | UC-07 | Collection, Fulfillment | GET /orders/:id/handover; POST /lbi/verify-handover | fulfillment | Handover, Order | API integration, browser operations |
| FR-18 | Mock settlement | UC-06, UC-07 | Simulated ledger | POST /lbi/settle | ledger + fulfillment | Pool, Order, LedgerEntry | API integration, browser operations |
| FR-19 | LBI margin and flat fee | UC-06, UC-07 | Ledger reconciliation | GET /admin/ledger | ledger | LedgerEntry | finance unit tests, API reconciliation |
| FR-20 | Operations console | UC-11 | Overview | GET /admin/dashboard | analytics | Pool, User, Order | browser role and operations |
| FR-21 | LBI provisioning and hub assignment | UC-10 | Seeded LBI sign-in | POST /auth/verify-otp | auth + seed | User, Hub | seeded role verified in API; provisioning UI tracked separately |
| FR-22 | Dispute and refund handling | UC-12 | Consumer dispute, Dispute queue | POST /orders/:id/dispute, /admin/disputes/:id/resolve | consumer + fulfillment | Dispute, LedgerEntry | API integration, browser dispute |
| FR-23 | FMCG catalog management | UC-09 | Catalog, Supplier catalog | GET /catalog/products; POST /admin/catalog/products | analytics + consumer | Product, Stock | seed and browser catalog |
| FR-24 | Sector analytics | UC-11 | Sector analytics | GET /admin/analytics, /admin/heatmap | analytics | Sector, Pool, Order | browser operations overview |
| FR-25 | Pool and mock transaction history | UC-02, UC-07 | My Pools, Transactions | GET /pools/mine, /escrow/transactions | consumer + views | Order, Pool, LedgerEntry | browser purchase and history |
| FR-26 | Audit trail | All | Audit log | GET /admin/audit-logs | transactional audit | Audit | API assertions, browser operations |

### Email sign-in revision, 2 December 2026

The project owner approved replacing phone verification with a six-digit email code across all three clients. Resend handles hosted delivery. A two-minute challenge, resend cooldown, attempt limits and verification precede session creation. Operator roles are assigned to configured individual addresses. Existing user identifiers, order history and sessions survive the additive migration. A legacy account without an assigned email requires verified account recovery before its records can be linked to an email identity.

### December demonstration revision

The December revision uses the shared white, graphite and cool-gray palette in `packages/design`, replacing the initial interface color proposal above. The landing photograph gives way to a scroll-driven isometric neighborhood. The reduced-motion view holds the photograph and offers the same map controls on demand. Each of the six demonstration SKUs has generated front, ingredient and detail views. [Pantry imagery](../design/pantry-photography.md)

Synthetic dataset v2 preserves the approved pool count and adds an independently reconcilable pool-hour panel. The model registry includes chronological holdout and cohort results. [Evaluation report](../ml/evaluation-v2.md)

FR-01 gains managed email/password enrollment alongside email-code sign-in. The API reads the managed session before issuing Byoo credentials. The first link from an unverified Neon email requires mailbox proof. The database stores a unique provider subject and preserves the existing order history and staff permissions.
