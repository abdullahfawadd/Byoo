"""Independent acceptance checks for Byoo's published synthetic dataset.

Run from the repository root with the ML project environment:
    uv run --project ml pytest -q scripts/data-quality

These tests deliberately read published files instead of calling the simulator.
"""

import hashlib
import json
import re
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import pytest


DATA = Path(__file__).resolve().parents[2] / "data"
SYNTHETIC = DATA / "synthetic"
SPLITS = {"train": 10_000, "validation": 2_000, "test": 2_000}
SECTORS = {"G-9", "G-10", "G-11", "F-10", "I-8", "F-7", "F-8", "E-11", "BLUE_AREA"}
CATALOG_MOQ = {
    "RICE-5KG": 40, "ATTA-10KG": 60, "OIL-5L": 50,
    "TEA-900G": 50, "GHEE-5KG": 40, "DAAL-5KG": 40,
}
COHORT = "pool_lifecycle_14000"
CANONICAL_LABEL = "moq_reached_before_expiry"


@pytest.fixture(scope="module")
def pools():
    return pd.read_parquet(SYNTHETIC / f"{COHORT}.parquet")


@pytest.fixture(scope="module")
def panel():
    return pd.read_parquet(SYNTHETIC / "pool_hours.parquet")


def test_published_artifacts_and_partitions(pools):
    manifest = json.loads((SYNTHETIC / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["seed"] == 42
    required = {
        f"synthetic/{COHORT}.csv", f"synthetic/{COHORT}.parquet",
        "synthetic/pool_hours.parquet", *(f"processed/{split}.csv" for split in SPLITS),
    }
    assert required <= set(manifest["sha256"])
    for name, digest in manifest["sha256"].items():
        with (DATA / name).open("rb") as stream:
            assert hashlib.file_digest(stream, "sha256").hexdigest() == digest, name

    csv = pd.read_csv(SYNTHETIC / f"{COHORT}.csv")
    pd.testing.assert_frame_equal(csv, pools, check_dtype=False)
    assert pools.poolId.is_unique
    assert set(pools.split) == SPLITS.keys()
    for split, size in SPLITS.items():
        expected = pools[pools.split == split].reset_index(drop=True)
        assert len(expected) == size
        release = pd.read_csv(DATA / "processed" / f"{split}.csv")
        pd.testing.assert_frame_equal(release, expected, check_dtype=False)
        assert set(expected[CANONICAL_LABEL]) == {0, 1}
        assert set(expected.sector) == SECTORS
        assert set(expected.productSku) == CATALOG_MOQ.keys()


def test_split_embargo_and_pool_clock(pools):
    clocks = pools[["createdAt", "observedAt", "effectiveCutoff", "outcomeAt"]].apply(
        pd.to_datetime, utc=True
    )
    assert clocks.observedAt.is_monotonic_increasing
    assert (clocks.createdAt <= clocks.observedAt).all()
    assert (clocks.observedAt < clocks.outcomeAt).all()
    assert (clocks.outcomeAt <= clocks.effectiveCutoff).all()
    assert (clocks.effectiveCutoff - clocks.createdAt).between(
        pd.Timedelta(hours=48), pd.Timedelta(hours=72)
    ).all()
    for previous, following in zip(SPLITS, ("validation", "test")):
        assert (
            clocks.loc[pools.split == previous, "outcomeAt"].max()
            < clocks.loc[pools.split == following, "createdAt"].min()
        ), f"Unmatured labels at {previous} → {following} boundary"
    local = clocks.observedAt.dt.tz_convert(ZoneInfo("Asia/Karachi"))
    np.testing.assert_array_equal(pools.weekday, local.dt.dayofweek)
    np.testing.assert_array_equal(pools.hourOfDay, local.dt.hour)
    np.testing.assert_allclose(pools.elapsedHours, (clocks.observedAt - clocks.createdAt).dt.total_seconds() / 3600)
    np.testing.assert_allclose(pools.remainingHours, (clocks.effectiveCutoff - clocks.observedAt).dt.total_seconds() / 3600)


def test_synthetic_provenance_and_snapshot_quantities(pools, panel):
    for frame in (pools, panel):
        assert pd.api.types.is_bool_dtype(frame.isSynthetic)
        assert frame.isSynthetic.all() and frame.poolId.str.fullmatch(r"SYN-\d+").all()
        sensitive = re.compile(r"(?:e.?mail|phone|address|contact|otp|password|token|userId|deviceId|householdId)", re.I)
        assert not [column for column in frame if sensitive.search(column)]
        assert not frame.isna().any().any()
        assert np.isfinite(frame.select_dtypes(include="number")).all(axis=None)
    for name in ["participantCount", "currentQuantity", "targetMoq", "finalQuantity", "competingActivePools"]:
        assert pd.api.types.is_integer_dtype(pools[name])
    assert pools.currentRadiusKm.between(2.5, 10).all()
    assert (pools.targetMoq == pools.productSku.map(CATALOG_MOQ)).all()
    assert (pools.participantCount >= 1).all()
    assert (pools.participantCount <= pools.currentQuantity).all()
    assert (pools.currentQuantity < pools.targetMoq).all()
    assert (pools.currentQuantity <= pools.finalQuantity).all()
    assert (pools.finalQuantity <= pools.targetMoq).all()
    np.testing.assert_array_equal(pools[CANONICAL_LABEL], pools.finalQuantity == pools.targetMoq)
    np.testing.assert_array_equal(pools[CANONICAL_LABEL], pools.reachedMoq)


def test_every_row_matches_the_online_feature_contract(pools, monkeypatch):
    monkeypatch.syspath_prepend(str(DATA.parent / "ml"))
    from pooling import FEATURES, INPUTS, Snapshot, features

    live = pools.loc[:, INPUTS]
    # Product and sector enums, bounds, finite values and field types use the API's
    # own validator. Dataset labels, IDs and audit-only columns never enter it.
    for row in live.to_dict(orient="records"):
        Snapshot.model_validate(row)
    expected = features(live)
    assert list(expected.columns) == FEATURES
    assert np.isfinite(expected.to_numpy()).all()
    pd.testing.assert_frame_equal(features(pools), expected)
    forbidden = {"poolId", "split", "outcomeAt", "finalQuantity", "reachedMoq", CANONICAL_LABEL}
    assert forbidden.isdisjoint(INPUTS) and forbidden.isdisjoint(FEATURES)


def test_replay_hourly_ledger_without_future_events(pools, panel):
    snapshots = pools.set_index("poolId").sort_index()
    assert set(panel.poolId) == set(snapshots.index)
    assert not panel.duplicated(["poolId", "hourIndex"]).any()
    history = panel.sort_values(["poolId", "hourIndex"])
    pool_history = history.groupby("poolId", sort=False)
    np.testing.assert_array_equal(history.hourIndex, pool_history.cumcount())
    for increment, balance in [("newQuantity", "quantity"), ("newParticipants", "participants")]:
        assert (history[increment] >= 0).all()
        np.testing.assert_array_equal(pool_history[increment].cumsum(), history[balance])
    assert (history.newParticipants <= history.newQuantity).all()
    np.testing.assert_array_equal(pool_history.first().participants, np.ones(len(snapshots), dtype=int))
    assert (pool_history.first().quantity >= 1).all()
    np.testing.assert_array_equal(pool_history.last().quantity, snapshots.finalQuantity)

    age = history.poolId.map(snapshots.elapsedHours)
    visible = history.loc[history.hourIndex <= age].copy()
    as_of = visible.groupby("poolId", sort=True).last()
    for observed, recovered in [
        ("currentQuantity", "quantity"), ("participantCount", "participants"),
        ("currentRadiusKm", "radiusKm"), ("competingActivePools", "competingActivePools"),
    ]:
        np.testing.assert_allclose(snapshots[observed], as_of[recovered])
    np.testing.assert_allclose(snapshots.elapsedHours + snapshots.remainingHours, as_of.cutoffHours)
    age = visible.poolId.map(snapshots.elapsedHours)
    for hours, increment, column in [
        (2, "newQuantity", "unitsLast2h"),
        (6, "newQuantity", "unitsLast6h"),
        (6, "newParticipants", "householdsLast6h"),
    ]:
        recent = visible[visible.hourIndex > age - hours]
        totals = recent.groupby("poolId")[increment].sum().reindex(snapshots.index, fill_value=0)
        np.testing.assert_array_equal(snapshots[column], totals)
    np.testing.assert_allclose(
        snapshots.recentJoinVelocity,
        snapshots.unitsLast2h / snapshots.targetMoq / snapshots.elapsedHours.clip(.1, 2),
    )
