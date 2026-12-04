"""Generate and audit the versioned snapshot and pool-hour datasets."""
import argparse
import hashlib
import json
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd

from generation.simulator import CATALOG, HOUR_FIELDS, simulate
from pooling import DATA_DIR, DATASET_VERSION, DENSITY, DERIVED, INPUTS, MOQ, SEED, SPLITS, features

PKT = timezone(timedelta(hours=5))
STARTS = {"train": (datetime(2024, 1, 8, tzinfo=PKT), 210),
          "validation": (datetime(2024, 8, 12, tzinfo=PKT), 42),
          "test": (datetime(2024, 10, 1, tzinfo=PKT), 42)}
EXTRA = {"poolId", "createdAt", "observedAt", "effectiveCutoff", "outcomeAt", "finalQuantity",
         "reachedMoq", "moq_reached_before_expiry", "initialLifetimeHours", "split", "isSynthetic",
         "unitsLast2h", "unitsLast6h", "householdsLast6h", "idleHours", "unitsNeeded",
         "requiredUnitsPerHour", "retailUnitPaisa", "wholesaleUnitPaisa", "platformFeePaisa",
         "pledgedNetSavingsPaisa", "productCategory", "packUnit", "sectorDensityCategory", "poolState"}


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def validate(frame):
    assert set(frame.columns) == set(INPUTS + DERIVED) | EXTRA
    assert len(frame) == sum(SPLITS.values()) and frame.poolId.is_unique
    assert frame.isna().sum().sum() == 0 and frame.observedAt.is_monotonic_increasing
    assert frame.isSynthetic.eq(True).all() and frame.poolState.eq("FORMING").all()
    assert frame.participantCount.ge(1).all() and frame.participantCount.le(frame.currentQuantity).all()
    assert frame.currentQuantity.lt(frame.targetMoq).all() and frame.unitsNeeded.eq(frame.targetMoq - frame.currentQuantity).all()
    assert frame.finalQuantity.between(frame.currentQuantity, frame.targetMoq).all()
    assert (frame.elapsedHours + frame.remainingHours).between(48, 72).all()
    assert (frame.targetMoq == frame.productSku.map(MOQ)).all() and frame.currentRadiusKm.between(2.5, 10).all()
    assert frame.reachedMoq.eq(frame.finalQuantity.eq(frame.targetMoq)).all()
    assert frame.moq_reached_before_expiry.eq(frame.reachedMoq).all()
    assert (frame.observedAt < frame.outcomeAt).all() and (frame.outcomeAt <= frame.effectiveCutoff).all()
    assert (frame.loc[frame.reachedMoq == 0, "outcomeAt"] == frame.loc[frame.reachedMoq == 0, "effectiveCutoff"]).all()
    assert set(frame.sector) == set(DENSITY) and set(frame.productSku) == set(MOQ)
    assert np.allclose(frame.joinVelocity, frame.fillRatio / frame.elapsedHours.clip(lower=.1))
    assert np.allclose(frame.recentJoinVelocity, frame.unitsLast2h / frame.targetMoq / frame.elapsedHours.clip(upper=2))
    assert frame.unitsLast2h.between(0, frame.unitsLast6h).all()
    assert frame.unitsLast6h.between(frame.householdsLast6h, frame.currentQuantity).all()
    assert np.allclose(frame.requiredUnitsPerHour, frame.unitsNeeded / frame.remainingHours)
    assert np.allclose(frame[DERIVED], features(frame)[DERIVED])
    for sku, (retail, wholesale, pack, category) in CATALOG.items():
        product = frame[frame.productSku == sku]
        assert product.retailUnitPaisa.eq(retail).all() and product.wholesaleUnitPaisa.eq(wholesale).all()
        assert product.packUnit.eq(pack).all() and product.productCategory.eq(category).all()
    assert frame.platformFeePaisa.eq(4000).all()
    assert frame.pledgedNetSavingsPaisa.eq(frame.currentQuantity * (frame.retailUnitPaisa - frame.wholesaleUnitPaisa)
                                        - frame.participantCount * frame.platformFeePaisa).all()
    groups = [frame[frame.split == key] for key in SPLITS]
    assert [len(group) for group in groups] == list(SPLITS.values())
    assert all(set(group.reachedMoq.unique()) == {0, 1} for group in groups)
    for previous, following in zip(groups, groups[1:]):
        assert previous.outcomeAt.max() < following.createdAt.min()
    return {key: {"rows": len(group), "positive": int(group.reachedMoq.sum()),
                  "negative": int((group.reachedMoq == 0).sum()),
                  "firstObservation": group.observedAt.min(), "lastObservation": group.observedAt.max(),
                  "lastOutcome": group.outcomeAt.max()} for key, group in zip(SPLITS, groups)}


def validate_panel(frame, panel):
    assert not panel.duplicated(["poolId", "hourIndex"]).any()
    assert panel.isSynthetic.eq(True).all() and panel.isna().sum().sum() == 0
    assert np.array_equal(panel.groupby("poolId", sort=False).cumcount(), panel.hourIndex)
    groups = panel.groupby("poolId", sort=False)
    assert groups.newQuantity.cumsum().eq(panel.quantity).all()
    assert groups.newParticipants.cumsum().eq(panel.participants).all()
    assert panel.newQuantity.between(panel.newParticipants, 3 * panel.newParticipants).all()
    assert panel.radiusKm.between(2.5, 10).all() and panel.cutoffHours.between(48, 72).all()
    assert panel.hourIndex.le(panel.cutoffHours).all()
    indexed = frame.set_index("poolId")
    end = groups.last().reindex(indexed.index)
    assert end.quantity.eq(indexed.finalQuantity).all()
    hours_to_outcome = (pd.to_datetime(indexed.outcomeAt) - pd.to_datetime(indexed.createdAt)).dt.total_seconds() / 3600
    assert end.hourIndex.eq(hours_to_outcome).all()
    elapsed = panel.poolId.map(indexed.elapsedHours)
    past = panel[panel.hourIndex <= elapsed]
    latest = past.groupby("poolId", sort=False).last().reindex(indexed.index)
    assert latest.quantity.eq(indexed.currentQuantity).all() and latest.participants.eq(indexed.participantCount).all()
    assert latest.radiusKm.eq(indexed.currentRadiusKm).all() and latest.competingActivePools.eq(indexed.competingActivePools).all()
    assert latest.cutoffHours.eq(indexed.elapsedHours + indexed.remainingHours).all()
    for width, field in [(2, "unitsLast2h"), (6, "unitsLast6h")]:
        recent = past[past.hourIndex > past.poolId.map(indexed.elapsedHours) - width]
        sums = recent.groupby("poolId", sort=False)[["newQuantity", "newParticipants"]].sum().reindex(indexed.index)
        assert sums.newQuantity.eq(indexed[field]).all()
        if width == 6:
            assert sums.newParticipants.eq(indexed.householdsLast6h).all()
    last_join = past[past.newQuantity > 0].groupby("poolId", sort=False).hourIndex.max().reindex(indexed.index)
    assert indexed.idleHours.eq(indexed.elapsedHours - last_join).all()


def quality_report(frame, panel, checks, attempts):
    views = {"sector": frame.sector, "sku": frame.productSku, "sectorSku": frame.sector + "/" + frame.productSku,
             "density": frame.sectorDensityCategory, "hour": frame.hourOfDay, "expansionCount": frame.radiusExpansionsCount,
             "ageBandHours": pd.cut(frame.elapsedHours, [0, 6, 24, 48, 72], include_lowest=True).astype(str)}
    cohorts = {}
    for name, values in views.items():
        table = frame.groupby(["split", values.rename("group")], observed=True).reachedMoq.agg(["size", "sum"]).reset_index()
        table.columns = ["split", "group", "rows", "reachedMoq"]
        table["rate"] = (table.reachedMoq / table.rows).round(4)
        cohorts[name] = table.to_dict("records")
    return {"datasetVersion": DATASET_VERSION, "rows": len(frame), "poolHours": len(panel),
            "candidateTrajectoriesDrawn": attempts, "closedBeforeSnapshotDiscarded": attempts - len(frame),
            "missingCounts": frame.isna().sum().to_dict(), "duplicatePoolIds": int(frame.poolId.duplicated().sum()),
            "duplicatePoolHours": int(panel.duplicated(["poolId", "hourIndex"]).sum()), "splits": checks,
            "cohorts": cohorts, "quantiles": frame[["fillRatio","recentJoinVelocity","competingActivePools",
            "requiredUnitsPerHour","idleHours","elapsedHours","remainingHours"]].quantile([0,.1,.5,.9,1]).round(5).to_dict()}


def generate(seed=SEED, output=DATA_DIR):
    rng = np.random.default_rng(seed)
    rows, history, attempts = [], [], 0
    for split, count in SPLITS.items():
        start, days = STARTS[split]
        for offset in sorted(rng.integers(days * 86400, size=count)):
            observed = start + timedelta(seconds=int(offset))
            trajectory = None
            while trajectory is None:
                attempts += 1
                trajectory = simulate(rng, observed, len(rows) + 1)
            row, hours = trajectory
            rows.append({**row, "split": split})
            history.extend(hours)
    frame = pd.DataFrame(rows)
    frame[DERIVED] = features(frame)[DERIVED]
    panel = pd.DataFrame.from_records(history, columns=HOUR_FIELDS)
    del history
    checks = validate(frame)
    validate_panel(frame, panel)
    synthetic, processed = output / "synthetic", output / "processed"
    synthetic.mkdir(exist_ok=True, parents=True)
    processed.mkdir(exist_ok=True, parents=True)
    csv = synthetic / "pool_lifecycle_14000.csv"
    parquet = csv.with_suffix(".parquet")
    hourly = synthetic / "pool_hours.parquet"
    report = synthetic / "quality_report.json"
    frame.to_csv(csv, index=False, lineterminator="\n")
    frame.to_parquet(parquet, index=False, compression="zstd")
    panel.to_parquet(hourly, index=False, compression="zstd")
    report.write_text(json.dumps(quality_report(frame, panel, checks, attempts), indent=2) + "\n", encoding="utf-8", newline="\n")
    paths = [csv, parquet, hourly, report]
    for split in SPLITS:
        path = processed / f"{split}.csv"
        frame[frame.split == split].to_csv(path, index=False, lineterminator="\n")
        paths.append(path)
    manifest = {"datasetVersion": DATASET_VERSION, "seed": seed, "rows": len(frame), "hourlyRows": len(panel),
                "missingValues": int(frame.isna().sum().sum()), "uniquePools": frame.poolId.nunique(),
                "splits": checks, "sha256": {p.relative_to(output).as_posix(): sha256(p) for p in paths}}
    (synthetic / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    from pathlib import Path
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", type=int, default=SEED)
    parser.add_argument("--output", type=Path, default=DATA_DIR)
    args = parser.parse_args()
    generate(args.seed, args.output)
