"""Compare frozen predictions at the same observation ages, without fitting."""
from pathlib import Path

import pandas as pd
from sklearn.metrics import brier_score_loss, roc_auc_score

ROOT = Path(__file__).resolve().parents[1]


def report(version):
    test = pd.read_csv(ROOT.parent / "data/processed/test.csv",
                       usecols=["poolId", "elapsedHours", "reachedMoq"])
    predictions = pd.read_csv(ROOT / "models" / version / "evaluation/holdout_predictions.csv")
    rows = test.merge(predictions, on=["poolId", "reachedMoq"], validate="one_to_one")
    assert len(rows) == len(test) == len(predictions) == 2000
    for name, group in [("early", rows[rows.elapsedHours < 6]),
                        ("later", rows[rows.elapsedHours >= 6]), ("all", rows)]:
        print(version, name, len(group),
              round(roc_auc_score(group.reachedMoq, group.xgboost), 4),
              round(brier_score_loss(group.reachedMoq, group.xgboost), 4))


if __name__ == "__main__":
    report("xgb-isb-v3")
