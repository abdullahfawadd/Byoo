"""Offline diagnostics on frozen predictors, one row per independent pool."""

import numpy as np
import pandas as pd
from sklearn.metrics import (average_precision_score, brier_score_loss, confusion_matrix,
                             f1_score, precision_recall_curve, roc_auc_score)


def validation_threshold(labels, probabilities):
    precision, recall, thresholds = precision_recall_curve(labels, probabilities)
    f1 = 2 * precision[:-1] * recall[:-1] / np.maximum(precision[:-1] + recall[:-1], 1e-12)
    return float(thresholds[np.argmax(f1)])


def cohort_reference(train, frame):
    """Smoothed train-only sector/SKU attainment rate; unseen pairs use the overall rate."""
    prior = train.reachedMoq.mean()
    counts = train.groupby(["sector", "productSku"]).reachedMoq.agg(["sum", "count"])
    estimates = (counts["sum"] + 20 * prior) / (counts["count"] + 20)
    keys = pd.MultiIndex.from_frame(frame[["sector", "productSku"]])
    return estimates.reindex(keys).fillna(prior).to_numpy()


def confidence_intervals(labels, probabilities, threshold, seed, draws=400):
    """Pool-level percentile bootstrap. Intervals condition on the fitted predictor."""
    rng = np.random.default_rng(seed)
    results = []
    for _ in range(draws):
        sample = rng.integers(len(labels), size=len(labels))
        y, p = labels[sample], probabilities[sample]
        if np.unique(y).size < 2:
            continue
        results.append((roc_auc_score(y, p), average_precision_score(y, p),
                        f1_score(y, p >= threshold, zero_division=0), brier_score_loss(y, p)))
    if not results:
        raise ValueError("bootstrap needs both holdout outcomes")
    bounds = np.quantile(results, [.025, .975], axis=0).T
    return {key: {"lower": float(lo), "upper": float(hi)} for key, (lo, hi) in
            zip(["rocAuc", "prAuc", "f1", "brierScore"], bounds, strict=True)}


def group_scores(frame, probabilities, threshold):
    """Slice labels and probabilities together by observation-time context."""
    duration = pd.cut(frame.remainingHours, [-np.inf, 2, 12, 36, np.inf],
                      labels=["0-2h", ">2-12h", ">12-36h", ">36h"])
    decision_band = pd.cut(probabilities, [-np.inf, .35, .85, np.inf], right=False,
                           labels=["low (<0.35)", "review [0.35,0.85)", "high (>=0.85)"])
    calendar = pd.to_datetime(frame.observedAt).dt.strftime("%Y-%m")
    groups = {"sector": frame.sector, "product": frame.productSku, "remainingTime": duration,
              "observationMonth": calendar, "probabilityBand": decision_band}
    labels = frame.reachedMoq.to_numpy()
    rows = []
    for dimension, values in groups.items():
        for name in sorted(pd.unique(values)):
            mask = np.asarray(values == name)
            y, p = labels[mask], probabilities[mask]
            tn, fp, fn, tp = confusion_matrix(y, p >= threshold, labels=[0, 1]).ravel().tolist()
            rows.append({"dimension": dimension, "group": str(name), "n": len(y),
                         "positives": int(y.sum()), "meanProbability": float(p.mean()),
                         "observedRate": float(y.mean()), "calibrationGap": float(p.mean() - y.mean()),
                         "brierScore": float(brier_score_loss(y, p)),
                         "rocAuc": float(roc_auc_score(y, p)) if np.unique(y).size == 2 else None,
                         "recall": tp / (tp + fn) if tp + fn else 0.,
                         "precision": tp / (tp + fp) if tp + fp else 0.,
                         "f1": float(f1_score(y, p >= threshold, zero_division=0)),
                         "tn": tn, "fp": fp, "fn": fn, "tp": tp})
    return rows
