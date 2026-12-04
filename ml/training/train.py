"""Tune on validation, then score the frozen candidates once on the temporal holdout."""

import hashlib
import json
from datetime import datetime, timezone
from importlib.metadata import version

import joblib
import numpy as np
import pandas as pd
import xgboost
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, average_precision_score, brier_score_loss,
                             confusion_matrix, f1_score,
                             precision_score, recall_score, roc_auc_score)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

from pooling import DATA_DIR, DATASET_VERSION, FEATURES, ML_DIR, MODEL_VERSION, SEED, SPLITS, features
from training.evaluation import cohort_reference, confidence_intervals, group_scores, validation_threshold
from training.generate import sha256, validate

MODEL_DIR = ML_DIR / "models" / MODEL_VERSION


def candidates():
    return {
        "logistic": [
            ({"C": c}, make_pipeline(StandardScaler(), LogisticRegression(C=c, max_iter=1500, random_state=SEED)))
            for c in [.1, 1., 10.]
        ],
        "randomForest": [
            ({"maxDepth": depth, "minLeaf": leaf},
             RandomForestClassifier(n_estimators=100, max_depth=depth, min_samples_leaf=leaf,
                                    n_jobs=2, random_state=SEED))
            for depth, leaf in [(6, 12), (10, 8), (14, 5)]
        ],
        "xgboost": [
            ({"maxDepth": depth, "nEstimators": trees, "learningRate": rate},
             XGBClassifier(max_depth=depth, n_estimators=trees, learning_rate=rate,
                           objective="binary:logistic", eval_metric="logloss", tree_method="hist",
                           min_child_weight=5, subsample=.85, colsample_bytree=.90,
                           early_stopping_rounds=24, n_jobs=2, random_state=SEED))
            for depth, trees, rate in [(2, 320, .06), (3, 280, .055), (4, 240, .05)]
        ],
    }


def scores(y, probability, threshold):
    pred = probability >= threshold
    intervals = np.minimum((probability * 10).astype(int), 9)
    bins, ece = [], 0.
    for i in range(10):
        mask = intervals == i
        count = int(mask.sum())
        observed = float(np.mean(y[mask])) if count else None
        mean = float(np.mean(probability[mask])) if count else None
        if count:
            ece += count / len(y) * abs(mean - observed)
        bins.append({"lower": i / 10, "upper": (i + 1) / 10, "count": count,
                     "meanProbability": mean, "observedPositiveRate": observed})
    return {
        "rocAuc": float(roc_auc_score(y, probability)),
        "prAuc": float(average_precision_score(y, probability)),
        "accuracy": float(accuracy_score(y, pred)), "precision": float(precision_score(y, pred, zero_division=0)),
        "recall": float(recall_score(y, pred, zero_division=0)), "f1": float(f1_score(y, pred, zero_division=0)),
        "confusionMatrix": confusion_matrix(y, pred, labels=[0, 1]).tolist(),
        "brierScore": float(brier_score_loss(y, probability)), "calibration": bins,
        "expectedCalibrationError": float(ece), "n": len(y),
    }


def tune(key, options, x, y, xval, yval):
    best, trials = None, []
    for params, model in options:
        if key == "xgboost":
            model.fit(x, y, eval_set=[(xval, yval)], verbose=False)
            params = {**params, "fittedRounds": model.best_iteration + 1}
        else:
            model.fit(x, y)
        prob = model.predict_proba(xval)[:, 1]
        auc = float(roc_auc_score(yval, prob))
        trials.append({"parameters": params, "validationRocAuc": auc})
        if best is None or auc > best[0]:
            best = (auc, model, params, prob)
    _, model, params, prob = best
    threshold = validation_threshold(yval, prob)
    if key == "xgboost":
        # The classifier stops prediction at best_iteration. Native Booster normally uses
        # all trees, including patience rounds; persist exactly the trees we evaluated.
        model = model.get_booster()[:model.best_iteration + 1]
        gain = model.get_score(importance_type="gain")
        importance = np.array([gain.get(feature, 0.0) for feature in FEATURES])
    elif key == "logistic":
        importance = np.abs(model[-1].coef_[0])
    else:
        importance = model.feature_importances_
    total = float(importance.sum())
    ranking = sorted(zip(FEATURES, importance), key=lambda pair: -pair[1])
    card = {"selectedParameters": params, "validationTrials": trials, "classificationThreshold": threshold,
            "validation": scores(yval, prob, threshold),
            "featureImportance": [{"feature": name, "weight": float(weight) / total} for name, weight in ranking]}
    return model, card


def train():
    manifest = json.loads((DATA_DIR / "synthetic" / "manifest.json").read_text(encoding="utf-8"))
    if manifest["datasetVersion"] != DATASET_VERSION or manifest["seed"] != SEED:
        raise ValueError("canonical training requires the registered data version and seed")
    for relative, expected in manifest["sha256"].items():
        if sha256(DATA_DIR / relative) != expected:
            raise ValueError(f"dataset checksum mismatch: {relative}")
    frames = {key: pd.read_csv(DATA_DIR / "processed" / f"{key}.csv") for key in SPLITS}
    validate(pd.concat(frames.values(), ignore_index=True))
    x, xv = features(frames["train"]), features(frames["validation"])
    y, yv = frames["train"].reachedMoq.to_numpy(), frames["validation"].reachedMoq.to_numpy()
    fitted = {key: tune(key, options, x, y, xv, yv) for key, options in candidates().items()}
    reference_val = cohort_reference(frames["train"], frames["validation"])
    reference_threshold = validation_threshold(yv, reference_val)
    xt, yt = features(frames["test"]), frames["test"].reachedMoq.to_numpy()
    evaluation = MODEL_DIR / "evaluation"
    evaluation.mkdir(exist_ok=True, parents=True)
    cards, artifacts, slices = {}, {}, []
    predictions = frames["test"][["poolId", "observedAt", "sector", "productSku", "reachedMoq"]].copy()
    reference_test = cohort_reference(frames["train"], frames["test"])
    predictions["cohortReference"] = reference_test
    for key, (model, card) in fitted.items():
        path = MODEL_DIR / (key + (".ubj" if key == "xgboost" else ".joblib"))
        if key == "xgboost":
            model.save_model(path)
            probabilities = model.predict(xgboost.DMatrix(xt, nthread=1))
        else:
            joblib.dump(model, path, compress=3)
            probabilities = model.predict_proba(xt)[:, 1]
        threshold = card["classificationThreshold"]
        card["holdout"] = scores(yt, probabilities, threshold)
        card["holdout95PercentInterval"] = confidence_intervals(yt, probabilities, threshold, SEED)
        predictions[key] = probabilities
        card["holdoutGroups"] = group_scores(frames["test"], probabilities, threshold)
        slices.extend({"model": key, **row} for row in card["holdoutGroups"])
        artifacts[path.name] = sha256(path)
        cards[key] = card
    result = {
        "modelVersion": MODEL_VERSION, "datasetVersion": DATASET_VERSION, "seed": SEED,
        "trainedAt": datetime.now(timezone.utc).isoformat(), "servingModel": "xgboost",
        "trainingData": "independent synthetic Islamabad pools", "features": FEATURES,
        "splitSizes": SPLITS, "splits": manifest["splits"], "models": cards,
        "featureImportance": cards["xgboost"]["featureImportance"], "artifactSha256": artifacts,
        "datasetSha256": manifest["sha256"], "packages": {"xgboost": xgboost.__version__,
            **{k: version(k) for k in ["numpy", "pandas", "scikit-learn", "pyarrow", "joblib"]}},
        "featureContractSha256": hashlib.sha256((ML_DIR / "pooling.py").read_bytes().replace(b"\r\n", b"\n")).hexdigest(),
        "cohortReference": {"method": "train-only sector/SKU rate with 20 global-prior pseudo-pools",
                            "classificationThreshold": reference_threshold,
                            "holdout": scores(yt, reference_test, reference_threshold)},
        "uncertainty": {"method": "independent holdout pool percentile bootstrap",
                        "replicates": 400, "confidenceLevel": .95, "seed": SEED},
    }
    predictions.to_csv(evaluation / "holdout_predictions.csv", index=False, lineterminator="\n")
    pd.DataFrame(slices).to_csv(evaluation / "group_metrics.csv", index=False, lineterminator="\n")
    result["evaluationSha256"] = {p.name: sha256(p) for p in sorted(evaluation.glob("*.csv"))}
    (MODEL_DIR / "metrics.json").write_text(json.dumps(result, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print("Model           ROC-AUC    Avg precision    F1       Brier    Holdout N")
    for key, card in cards.items():
        m = card["holdout"]
        print(f"{key:<14}  {m['rocAuc']:.4f}     {m['prAuc']:.4f}          {m['f1']:.4f}   {m['brierScore']:.4f}   {m['n']}")


if __name__ == "__main__":
    train()
