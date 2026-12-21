# FYP2 · Forecasting minimum order attainment

The [dataset](../../data/synthetic/data_card.md) has 14,000 freshly simulated pools. Each contributes one training, validation or test example. The 747,431 hourly records reconstruct those same pools. No household transactions were collected. The simulation now includes delayed starts, launch surges, price sensitivity after the fee and local shopping shifts. Demand regimes are hidden from the estimators. The sampling design emphasizes early decisions.

The chronological split uses 10,000 pools for fitting, 2,000 for validation and 2,000 for testing. Label maturity gaps separate splits. Inputs use only information available at observation time. The model computes seven additional pace and calendar features at both training and prediction time. The previous data and training code remain available at Git commit 54e52e9.

| Estimator | ROC-AUC | Average precision | F1 | Brier |
|---|---:|---:|---:|---:|
| Logistic regression | 0.8854 | 0.8091 | 0.7280 | 0.1318 |
| Random forest | 0.8826 | 0.8079 | 0.7247 | 0.1329 |
| XGBoost | 0.8851 | 0.8086 | 0.7302 | 0.1319 |

XGBoost remains the configured service model. Logistic regression is competitive. Differences this small do not demonstrate superiority. The revised holdout differs from v2, so comparing headline scores across versions cannot isolate a model improvement.

| Age at observation | Pools | XGBoost ROC-AUC | Brier |
|---|---:|---:|---:|
| Under six hours | 553 | 0.7572 | 0.1970 |
| Six hours or more | 1,447 | 0.9210 | 0.1070 |

Young pools have much less evidence. The product flags early predictions, identifies rules-based fallback and hides stale snapshots. Feature contributions describe the model calculation. Synthetic scores cannot establish real-world accuracy.

Follow the [reproduction instructions](../../ml/README.md), then run `python -m training.age_report` in the ml directory. The [registry](../../ml/models/xgb-isb-v3/metrics.json) and [holdout predictions](../../ml/models/xgb-isb-v3/evaluation/holdout_predictions.csv) record the fitted results.
