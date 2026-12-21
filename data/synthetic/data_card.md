# Synthetic Islamabad buying pools · release 2

`isb-pools-synthetic-v3` contains **14,000 independent pool trajectories**. One snapshot per trajectory records the information available while a pool is forming. A second table records **747,431 pool-hour observations**, including the terminal event. The target is whether the pledged quantity reaches the supplier minimum by the inclusive cutoff known at the snapshot. Seed 42 controls simulation and sampling. The unit of analysis is a pool. No customer, address, payment or supplier transaction was observed.

## Choose a file

| File | Grain and use |
|---|---|
| [Snapshot CSV](pool_lifecycle_14000.csv) / [Parquet](pool_lifecycle_14000.parquet) | Equivalent 46-column tables for descriptive analysis and compatibility with tabular tools. |
| [Pool hours](pool_hours.parquet) | Each row is one elapsed-hour boundary. Reconstruct pledges, competitors, radius and the cutoff in force at that moment. |
| [Training](../processed/train.csv), [validation](../processed/validation.csv), [test](../processed/test.csv) | Chronological partitions with distinct pool IDs. Use training for fitting, validation for model choice and thresholds, and test for final scoring. |
| [Dictionary](data_dictionary.md), [quality report](quality_report.json), [manifest](manifest.json) | Column definitions, cohort coverage, missing values, actual split dates and file SHA-256 digests. |

## Provenance and sampling

Six packaged FMCG products and their minimums, retail references, wholesale prices and flat Rs 40 fee come from the project catalog. The sector weights, density and demand indices, shopping hours, basket distributions and time variation are modeling assumptions. They represent a possible Islamabad demonstration market. The source implements those assumptions in [the simulator](../../ml/generation/simulator.py).

A pool begins with one household pledging one to three units. An initial deadline is sampled from 48, 54, 60, 66 or 72 hours. Hourly household arrivals depend on the SKU, density, weekday, hour, radius and local competition. Synthetic calendar cycles, persistent pool affinity, daily variation and temporary demand shocks produce heterogeneous trajectories. Competition evolves in six-hour steps and represents other forming pools for the same SKU within 10 km. Each trajectory has its own simulated local market. Pledges stop at the supplier MOQ. Conditional on enough demand, the final household may take the remaining unit or units.

Version 3 adds delayed discovery, fading launch interest, varying local shopping peaks and sensitivity to savings after the flat fee. Daily variation changes at local midnight. These are uncalibrated assumptions. The regime and sensitivity are hidden from training. Pool identifiers are local to each dataset version.

Observation times are sampled within three fixed calendar windows. Pool age at observation is sampled at quarter-hour resolution, with extra observations during the first six hours. The generator made 17,776 candidate draws to retain 14,000 still-forming pools. The omitted 3,776 had already reached MOQ or expired before their scheduled snapshot. This conditioning matters when estimating completion rates.

Before observation an illustrative operator can widen discovery while a pool approaches expiry and extend by up to four hours within the 72-hour cap. After observation, the simulator holds the radius and cutoff fixed to define a consistent forecasting target. The deployed worker handles subsequent operational interventions separately.

## Label maturity and coverage

| Split | Rows | Reached MOQ | Below MOQ | Positive rate | Observation dates in Pakistan, 2024 |
|---|---:|---:|---:|---:|---|
| Train | 10,000 | 3,539 | 6,461 | 35.39% | Jan 8–Aug 4 |
| Validation | 2,000 | 756 | 1,244 | 37.80% | Aug 12–Sep 22 |
| Holdout | 2,000 | 712 | 1,288 | 35.60% | Oct 1–Nov 11 |

Every earlier split's latest outcome predates the next split's earliest pool creation. Each split includes both outcomes. All nine sectors and all six SKUs appear in the release. [Coverage by sector, SKU, hour, age and expansion count](quality_report.json)

## Read the data

From the repository root, this example calculates holdout attainment by SKU and reconstructs the prefix visible to one household pool forecast.

```python
import pandas as pd

snapshots = pd.read_parquet("data/synthetic/pool_lifecycle_14000.parquet")
hours = pd.read_parquet("data/synthetic/pool_hours.parquet")
holdout = snapshots.loc[snapshots["split"] == "test"]
print(holdout.groupby("productSku")["moq_reached_before_expiry"].agg(["size", "mean"]))
pool = holdout.iloc[0]
history = hours.loc[(hours.poolId == pool.poolId) & (hours.hourIndex <= pool.elapsedHours)]
assert history.iloc[-1].quantity == pool.currentQuantity
```

The online model uses an explicit input allowlist and recomputes derived features. Identifiers, split membership, terminal quantity, resolution timestamps, labels and pool hours after observation must stay out of training inputs. Joining the entire hour table before a forecast would leak the answer.

## Interpretation

Use this release for reproducible pipeline tests, QA of pool arithmetic and comparisons under the stated simulation. The simulator does not model repeated households across pools, competing pools sharing a finite population, failed checkouts, refunds or actual purchases. The simulated cohort cannot establish Islamabad demand, real-world savings, the causal impact of expanding a radius, or forecast accuracy on live customers. Monetary columns describe hypothetical pledged savings before checkout. [Training and evaluation guide](../../ml/README.md)
