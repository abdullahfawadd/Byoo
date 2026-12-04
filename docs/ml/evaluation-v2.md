# Pool viability evaluation · xgb-isb-v2

The serving target is whether a synthetic forming pool reaches its SKU minimum by its effective cutoff. The project specifies XGBoost as its primary model. Logistic regression had the highest holdout ROC-AUC, F1 and lowest Brier loss of the three estimators in this run.

## Training design

One observation per independent pool enters the estimator. Generation seed 42 and the chronological 10,000 / 2,000 / 2,000 split are fixed. All earlier labels mature before subsequent pools are created. The 39 model features are computed by the same function used in the API. The scaler for logistic regression fits on training rows only.

For each estimator we tested three predefined configurations, chose the highest validation ROC-AUC, and selected the classification threshold that maximized validation F1. Logistic regression selected C = 10. The 100-tree random forest selected depth 14 and a five-pool minimum leaf. XGBoost chose depth 4 and a 0.05 learning rate with validation early stopping. We exported the first 184 boosting rounds. Models and thresholds were frozen before scoring the holdout. The train-only cohort reference estimates each sector/SKU success rate with 20 pseudo-pools at the overall training rate. [Training source](../../ml/training/train.py) · [Versioned registry](../../ml/models/xgb-isb-v2/metrics.json)

## Synthetic holdout results

The final cohort contains 2,000 pools, including 703 that reached MOQ. PR-AUC means average precision. All scores use MOQ attainment as the positive class.

| Estimator | ROC-AUC | Precision | Recall | F1 | Accuracy | Brier |
|---|---:|---:|---:|---:|---:|---:|
| Sector/SKU reference | 0.6256 | 0.3842 | 0.9246 | 0.5428 | 0.4525 | 0.2176 |
| Logistic regression | 0.9239 | 0.7342 | 0.8250 | 0.7770 | 0.8335 | 0.1065 |
| Random forest | 0.9207 | 0.7688 | 0.7852 | 0.7769 | 0.8415 | 0.1086 |
| XGBoost | 0.9202 | 0.7366 | 0.7994 | 0.7667 | 0.8290 | 0.1090 |

Average precision was 0.8780 for logistic regression, 0.8729 for random forest and 0.8735 for XGBoost. At its learned threshold of 0.4192, XGBoost returned 1,096 true negatives, 201 false positives, 141 false negatives and 562 true positives. This classification threshold is separate from the radius intervention thresholds of 0.35 and 0.85.

The XGBoost ROC-AUC interval was 0.9092–0.9317 from 400 independent holdout-pool bootstrap resamples. Its absolute bin-weighted calibration error was 0.0251 using ten equal-width bins. The G-11 simulation had 96 positive pools and recall of 0.917. E-11 had 55 positives and recall of 0.600. The smaller Blue Area cohort had 24 positives and recall of 0.625. Always inspect the counts when interpreting subgroup rates. [Cohort scores](../../ml/models/xgb-isb-v2/evaluation/group_metrics.csv) · [Per-pool probabilities](../../ml/models/xgb-isb-v2/evaluation/holdout_predictions.csv)

## What this evaluation supports

The dataset and model registry record byte-level hashes, dependencies and the ordered feature contract. Tests reload each binary, reproduce the exported holdout probabilities, and reconcile cohort confusion matrices to the aggregate. An independent replay checks partial trajectories at the snapshot and final quantities at resolution.

These are measurements under a specified synthetic market. The intervals represent sampling uncertainty among those simulated holdout pools. Calibration may change under different real households, merchant prices or acquisition patterns. Cross-pool household behavior, checkout abandonment and responses to later interventions require separate operational evidence. [Dataset card](../../data/synthetic/data_card.md)
