# Islamabad pool dataset dictionary · v3

One snapshot describes a unique forming pool. All quantity fields count whole sellable packs of that SKU. Timestamp strings are ISO 8601 with an explicit +05:00 offset. Parse them before date operations. The [release manifest](manifest.json) records row counts and checksums.

## Observation inputs

| Field | Type and unit | Definition at observation |
|---|---|---|
| `sector` | category | G-9, G-10, G-11, F-10, I-8, F-7, F-8, E-11 or BLUE_AREA. |
| `productSku` | category | RICE-5KG, ATTA-10KG, OIL-5L, TEA-900G, GHEE-5KG or DAAL-5KG. |
| `currentRadiusKm` | decimal km | Effective discovery radius, starting at 2.5 km with a 10 km cap. |
| `currentQuantity` | integer packs | Cumulative quantity pledged through observation. Strictly below MOQ. |
| `targetMoq` | integer packs | Supplier minimum. In SKU order above the targets are 40, 60, 50, 50, 40 and 40. |
| `participantCount` | integer households | Distinct pledging households through observation. |
| `joinVelocity` | fraction of MOQ/hour | Fill ratio divided by elapsed hours, using a 0.1-hour minimum denominator in serving. |
| `recentJoinVelocity` | fraction of MOQ/hour | Units pledged in the last two hours divided by MOQ and the smaller of two hours and pool age. |
| `competingActivePools` | integer pools | Other forming, unexpired same-SKU pools within a 10 km center-to-center radius. Simulated exogenously here. |
| `elapsedHours` | decimal hours | Observation time minus creation time. |
| `remainingHours` | decimal hours | Effective cutoff at observation minus observation time. |
| `radiusExpansionsCount` | integer | Radius expansions at or before observation. |
| `weekday` | integer 0–6 | Local weekday at observation, with Monday as zero. |
| `hourOfDay` | integer 0–23 | Local clock hour at observation. |

## Additional observation-time measurements

| Field | Type and unit | Definition |
|---|---|---|
| `poolId` | string key | Synthetic trajectory identifier. Joins the hour table and evaluation predictions. |
| `createdAt` | timestamp string | Start of the pool and first pledge. |
| `observedAt` | timestamp string | As-of timestamp for features. |
| `effectiveCutoff` | timestamp string | Last eligible pledge time known when forecasting. |
| `initialLifetimeHours` | integer hours | Initial window sampled from 48, 54, 60, 66 or 72 hours. |
| `unitsLast2h`, `unitsLast6h` | integer packs | Accepted units in the trailing two or six hours, including the initial pledge if inside the window. |
| `householdsLast6h` | integer households | New households associated with pledges in the last six hours. |
| `idleHours` | decimal hours | Time since the most recent positive pledge batch. |
| `unitsNeeded` | integer packs | MOQ minus current quantity. |
| `requiredUnitsPerHour` | decimal packs/hour | Remaining units divided by the exact remaining time. |
| `retailUnitPaisa`, `wholesaleUnitPaisa` | integer paisa/pack | Project catalog reference and wholesale price. 100 paisa = Rs 1. |
| `platformFeePaisa` | integer paisa/order | Flat fee of 4,000 paisa for each participant order. |
| `pledgedNetSavingsPaisa` | integer paisa | Current quantity × (retail − wholesale) minus participant count × flat fee. Pool-level estimate before payment. |
| `productCategory`, `packUnit` | text | Catalog category and display pack size. |
| `sectorDensityCategory` | category | LOW below index 0.9, HIGH at or above 1.1, MEDIUM otherwise. |
| `poolState` | category | FORMING for every retained snapshot. |
| `isSynthetic` | boolean | True throughout the release. |
| `sectorDensity`, `productDemand` | decimal indices | Versioned scenario multipliers for sector and SKU. |
| `fillRatio` | decimal fraction | Current quantity / MOQ. |
| `averagePledge` | decimal packs/household | Current quantity / participant count. |
| `weekend`, `evening` | numeric indicators 0/1 | Saturday/Sunday and local hour from 17 through 22 inclusive. |
| `lifecycleFraction` | decimal fraction | Elapsed hours / (elapsed + remaining hours). |

## Labels and split metadata

| Field | Type | Use |
|---|---|---|
| `split` | category | Fixed training (train), validation (validation), or holdout (test) population. |
| `outcomeAt` | timestamp string | First hourly boundary that reaches MOQ or the expiry boundary for an unsuccessful pool. Retrospective. |
| `finalQuantity` | integer packs | Accepted quantity when the pool reaches MOQ or expires. Retrospective. |
| `moq_reached_before_expiry` | integer 0/1 | Defined target. One when the pool reaches MOQ by the inclusive effective cutoff. |
| `reachedMoq` | integer 0/1 | Identical compatibility label, preserved for existing clients and report consumers. |

## Pool-hour panel

The compound key in `pool_hours.parquet` is (`poolId`, `hourIndex`). Hour zero contains the initiator’s accepted pledge. The final row holds the outcome.

| Field | Type and unit | Meaning |
|---|---|---|
| `poolId` | string key | Matches one snapshot. |
| `hourIndex` | integer hours | Boundary since creation, beginning at zero. |
| `newQuantity`, `newParticipants` | integers, packs and households | Accepted increments booked at the boundary. |
| `quantity`, `participants` | integers, packs and households | Cumulative totals including this boundary. |
| `radiusKm`, `cutoffHours` | km and hours since creation | Radius and expiry in force at this boundary. |
| `competingActivePools` | integer pools | Local competition at this boundary. |
| `isSynthetic` | boolean | Explicit provenance for every event row. |

At inference, the shared [feature function](../../ml/pooling.py) selects 14 wire fields, one-hot encodes sector and SKU, recomputes the seven derived snapshot measurements, and adds twelve pace and calendar transforms. Seven capture regularized projected fill, household pace, recent share, evening and weekend hours remaining, change in pace and units needed per current household. The other five are remaining units, required fraction of MOQ per hour with a one-hour minimum denominator, recent velocity minus that requirement, and the sine and cosine of the 24-hour clock. The ordered model signature and trained feature importances appear in the [registry](../../ml/models/xgb-isb-v3/metrics.json).
