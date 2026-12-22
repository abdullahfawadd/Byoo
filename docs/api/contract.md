# Byoo v1 service contracts

REST uses JSON under `/v1`, returns the resource directly, and returns errors as `{error:{code,message,requestId}}`. Dates are ISO 8601 UTC. Money is integer paisa. `Idempotency-Key` is client-generated for joining, checkout and settlement. `@byoo/contracts` provides common TypeScript wire types.

| Method and path | Input | Result |
|---|---|---|
| POST /auth/request-otp | email | challengeId, expiresIn, resendAfter |
| POST /auth/password/signup | email, password, name, client (web/mobile) | Byoo session or verificationRequired and mailbox challenge |
| POST /auth/password/signin | email, password, client (web/mobile) | Byoo session or verificationRequired and mailbox challenge |
| POST /auth/verify-otp | email, challengeId, otp, client (web/mobile) | user, accessToken and refreshToken for mobile |
| GET /auth/me | session | User |
| POST /auth/profile | name, sector, preferences | User |
| POST /auth/refresh | mobile refreshToken or cookie | User and rotated mobile tokens |
| POST /auth/logout | session | success |
| GET /catalog/categories | | Category[] |
| GET /catalog/products | q, category | Product[] |
| GET /catalog/products/:id | | Product |
| GET /pools/nearby | sector, optional lat/lng, q, category | Pool[] |
| GET /pools/:id | | Pool |
| POST /pools/seed | productId, sector, quantity, durationHours, optional lat/lng | Pool |
| POST /pools/join | poolId, quantity, optional lat/lng | Order |
| GET /pools/mine | | Order[] |
| GET /pools/:id/participants | | count |
| GET /pools/:id/tracker | | pool, events |
| POST /payments/intent | owned orderId and Idempotency-Key | Stripe test clientSecret and publishableKey |
| POST /stripe/webhook | raw signed Stripe event | 200 when handled or ignored |
| POST /admin/payments/:action | platform only, orderId, action reconcile, refund or transfer | orderId and action |
| POST /auth/password/recovery | email, then email with otp and password | success |
| GET /auth/google/status | exact consumer Origin | enabled for browser and mobile exchange, no provider secrets |
| POST /auth/google/session | trusted browser, verified Neon cookie, optional S256 challenge | web session or single-use code |
| POST /auth/google/mobile | code and verifier | mobile session |
| GET /escrow/transactions | | Order[] |
| GET /escrow/orders/:id | | Order |
| GET /orders/:id/handover | own eligible order | code, expiresAt |
| POST /orders/:id/dispute | category, description, optional evidenceUrl | Dispute |
| GET /disputes | | Dispute[] |
| GET /notifications | | Notification[] |
| POST /notifications/:id/read | | Notification |
| POST /notifications/device | token | success |
| POST /onboarding/events | event, step, sessionId | success |

Browser apps proxy the API at the same origin with Next.js rewrites. The API provides HttpOnly cookies with Secure in hosted environments and checks request origins on browser mutations. Android explicitly sets `client: "mobile"` on verification and stores its own tokens using SecureStore. Demo OTP is configured on the API and stays out of responses and logs.

| Method and path | Input | Result |
|---|---|---|
| GET /lbi/pools/pending | LBI role | Pool[] |
| GET /lbi/orders | LBI role | Fulfillment[] |
| POST /lbi/pools/:id/approve | optional notes | Fulfillment or NO_ELIGIBLE_SUPPLIER error |
| POST /lbi/pools/:id/reject | reason | Pool |
| POST /lbi/orders/:id/confirm | | Fulfillment |
| POST /lbi/orders/:id/dispatch | | Fulfillment |
| POST /lbi/verify-hub-arrival | fulfillmentId, packagingIntact, sealVerified, quantityMatches, inspectedUnits | Fulfillment |
| POST /lbi/verify-handover | orderId, code | Order |
| POST /lbi/settle | poolId, idempotency header | reconciliation |
| GET /admin/dashboard | platform admin | Dashboard |
| GET /admin/analytics | platform admin | Analytics |
| GET /admin/heatmap | platform admin | GeoJSON sector demand |
| GET /admin/analytics/export | platform admin | CSV order export |
| GET /admin/suppliers | platform admin | SupplierOffer[] |
| POST /admin/catalog/products | name, sku, categoryId, unit, retailPrice, wholesalePrice, targetMoq, optional description and durationHours | Product |
| GET /admin/ledger | platform admin | LedgerOverview |
| GET /admin/disputes | platform admin | Dispute[] |
| POST /admin/disputes/:id/review | notes | Dispute |
| POST /admin/disputes/:id/resolve | notes, resolution NO_REFUND/FULL_REFUND/PARTIAL_REFUND, damagedQuantity optional | Dispute |
| GET /admin/audit-logs | platform admin | AuditRecord[] |
| GET /admin/ai/metrics | platform admin | AIOverview |

`GET /v1/health` is liveness and `GET /v1/health/ready` checks infrastructure. Socket.IO uses `pool:subscribe` and `pool:update`. Refresh authoritative data after reconnect and committed changes.

## Machine learning

`competingActivePools` counts other unexpired, forming pools for the same SKU whose centers are within 10 km of the observation. The API uses spheroidal PostGIS distance for seed-time and subsequent predictions. Discovery eligibility continues to use each pool’s own radius.

`POST /v1/ai/predict-viability` and `POST /v1/ai/optimize-radius` accept camelCase `AiFeatures`. Prediction returns probability (0–1), healthScore (0–100), modelVersion, timestamp, explanation and fallback. Optimization also returns decision, radii, expansion eligibility, cancellation recommendation and step. The Node API applies the DB state, cutoff and lock independently. `GET /v1/ai/hot-opportunities` reads eligible candidates from `GET /v1/ai/candidates` using a shared internal bearer where configured. Metrics include an explicit synthetic label.

Stripe orders expose payment state, confirmed date, amount, receipt, refunded amount and transfer state. The provider record takes precedence over legacy ledger labels. Existing status names remain for the original fulfilment compatibility rules. A local release allocates the supplier and hub shares. A separate administrator request submits the supplier transfer. Consumer redirects and native sheet completion never confirm an order.

## Android 1.7 and forecast additions

Pool responses may include a nullable forecast with probability (0–1), modelVersion, fallback, assessedAt, reasons and early. It requires an unexpired forming pool with matching quantity and an evaluation within 15 minutes. Early covers ages under six hours.

Android routes the Google return to /google-return. A pending state and verifier are held in SecureStore for up to ten minutes. The server exchanges a single-use code bound to that verifier within 60 seconds.

Every two minutes the Stripe sandbox recovery job rechecks unsettled intents and submits outstanding approved refund amounts in integer paisa. Only provider reconciliation records refunds. An administrator must still authorize any eligible sandbox supplier transfer. Local allocations do not establish provider settlement or legal escrow.

Domain balances, refunds and supplier entitlements remain integer paisa. For a linked Stripe test transfer, use the charge’s balance transaction currency and round the gross provider amount times supplier entitlement divided by gross charge to the nearest minor unit. The audit records the original paisa and provider amount and currency separately. Reversal targets use the same original charge basis.
