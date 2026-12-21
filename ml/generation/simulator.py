"""Hourly event generator. Hidden demand assumptions never enter the observation table."""

from datetime import timedelta

import numpy as np

from pooling import DEMAND, DENSITY, MOQ, density_band


# Appendix D catalog, in integer paisa per packaged unit. Mirrors prisma/fixtures.ts.
CATALOG = {
    "RICE-5KG": (245000, 209000, "5 kg pack", "staples"),
    "ATTA-10KG": (190000, 168000, "10 kg bag", "staples"),
    "OIL-5L": (380000, 338000, "5 litre tin", "oils"),
    "TEA-900G": (165000, 143000, "900 g pack", "beverages"),
    "GHEE-5KG": (295000, 235000, "5 kg tin", "oils"),
    "DAAL-5KG": (165000, 132000, "5 kg pack", "pulses"),
}
SECTOR_WEIGHTS = [.16, .145, .14, .10, .13, .07, .075, .105, .075]
SKU_WEIGHTS = [.22, .23, .18, .13, .12, .12]
SHOPPING = np.array([.48, .33, .25, .23, .23, .29, .42, .68, .88, .97, 1.04, 1.08,
                     1.12, 1.09, 1.02, 1.05, 1.20, 1.46, 1.69, 1.82, 1.74, 1.51, 1.25, .81])
HOURS = np.arange(72)
HOUR_FIELDS = ["poolId", "hourIndex", "newQuantity", "newParticipants", "quantity",
               "participants", "radiusKm", "cutoffHours", "competingActivePools", "isSynthetic"]


def arrival_process(rng, created, sector, sku):
    """Return hourly household intensities and active same-SKU competitors within 10 km."""
    hours = HOURS + created.hour
    weekday = ((hours // 24) + created.weekday()) % 7
    density, demand = DENSITY[sector], DEMAND[sku]
    # Correlated local demand across calendar time, sector and SKU. Phases are synthetic.
    calendar_day = created.toordinal() + hours // 24
    sector_index = list(DENSITY).index(sector)
    sku_index = list(DEMAND).index(sku)
    calendar = np.exp(.15 * np.sin(2 * np.pi * calendar_day / 30.44 + sku_index)
                      + .13 * np.cos(2 * np.pi * calendar_day / 17 + sector_index))
    # A birth/survival process updates the surrounding market every six hours.
    counts = [min(8, rng.poisson(.95 * density * demand))]
    for _ in range(12):
        counts.append(min(8, rng.binomial(counts[-1], .72) + rng.poisson(.30 * density * demand)))
    competitors = np.repeat(counts, 6)
    # Persistent local affinity, temporary disruptions/surges, and product-specific basket sizes.
    affinity = rng.lognormal(-.10, .46)
    shock = np.ones(72)
    if rng.random() < .43:
        start = int(rng.integers(1, 61))
        duration = int(rng.integers(4, 17))
        shock[start:start + duration] = rng.choice([.30, .50, 1.65, 2.15])
    # Local midnight resets the day effect, even for a pool opened at 23:00.
    daily = rng.lognormal(-.03, .25, 4)[hours // 24]
    # Delayed discovery, fading launch interest, and steady neighbourhoods.
    # These latent regimes are drawn before events, without the label or snapshot age.
    regime = rng.random()
    if regime < .24:
        delay = int(rng.integers(4, 19))
        shock *= np.where(HOURS < delay, .28, 1.16)
    elif regime < .45:
        shock *= .68 + 1.28 * np.exp(-HOURS / 15)
    # Some communities shop earlier or later. The fee weighs more on cheaper baskets.
    local_hour = (hours + rng.choice([-2, -1, 0, 1, 2], p=[.08,.16,.52,.16,.08])) % 24
    retail, wholesale = CATALOG[sku][:2]
    saving = (retail - wholesale - 4000) / retail
    sensitivity = rng.uniform(.4, 2.0)
    affinity *= np.exp(sensitivity * (saving - .13))
    rate = (.66 * density * demand * affinity * SHOPPING[local_hour] * calendar * daily * shock
            * np.where(weekday >= 5, 1.18, 1.) / (1 + .14 * competitors[:72]))
    return rate, competitors


def batches(rng, rates, sku, radius):
    multi = .32 if sku in {"TEA-900G", "DAAL-5KG", "RICE-5KG"} else .23
    weights = np.array([1.0 - multi, multi * .78, multi * .22])
    return rng.poisson(rates[:, None] * (radius / 2.5) ** .55 * weights)


def simulate(rng, observed, pool_index):
    sector = str(rng.choice(list(DENSITY), p=SECTOR_WEIGHTS))
    sku = str(rng.choice(list(DEMAND), p=SKU_WEIGHTS))
    moq = MOQ[sku]
    # Sample more young pools, including launch quarter-hours and quiet starts.
    age_limit = 6 if rng.random() < .16 else 72
    elapsed = int(rng.integers(1, age_limit * 4)) / 4
    created = observed - timedelta(hours=elapsed)
    deadline = int(rng.choice([48, 54, 60, 66, 72], p=[.43, .10, .17, .09, .21]))
    initial_deadline = deadline
    rates, competition = arrival_process(rng, created, sector, sku)
    radius, expansions = 2.5, 0
    arrivals = batches(rng, rates, sku, radius)
    quantity = int(rng.choice([1, 2, 3], p=[.70, .24, .06]))
    joined = quantity
    participants = new_members = 1
    pool_id = f"SYN-{pool_index:05d}"
    history = []
    snapshot = None
    for age in range(73):
        # Historical operators act before the observation. Afterward the known policy is held fixed.
        if age < elapsed and age == deadline - 2 and quantity < moq:
            fill = quantity / moq
            if .28 <= fill < .93 and radius < 10:
                step = 2 if fill < .50 and density_band(sector) == "LOW" else 1 if fill < .75 else .5
                radius = min(10., radius + step)
                deadline = min(72, deadline + 4)
                expansions += 1
                arrivals[age:] = batches(rng, rates[age:], sku, radius)
        history.append((pool_id, age, joined, new_members, quantity, participants,
                        radius, deadline, int(competition[age]), True))
        if age >= deadline or quantity == moq:
            if snapshot is None:
                return None
            snapshot.update(outcomeAt=(created + timedelta(hours=age)).isoformat(),
                            finalQuantity=quantity, reachedMoq=int(quantity == moq),
                            moq_reached_before_expiry=int(quantity == moq))
            return snapshot, history
        if age == int(elapsed):
            tail = history[-6:]
            units2 = sum(row[2] for row in tail[-2:])
            retail, wholesale, package, category = CATALOG[sku]
            snapshot = {
                "poolId": pool_id, "createdAt": created.isoformat(), "observedAt": observed.isoformat(),
                "effectiveCutoff": (created + timedelta(hours=deadline)).isoformat(),
                "sector": sector, "productSku": sku, "currentRadiusKm": radius, "currentQuantity": quantity,
                "targetMoq": moq, "participantCount": participants, "joinVelocity": quantity / moq / elapsed,
                "recentJoinVelocity": units2 / moq / min(2, elapsed), "competingActivePools": int(competition[age]),
                "elapsedHours": elapsed, "remainingHours": deadline - elapsed, "radiusExpansionsCount": expansions,
                "weekday": observed.weekday(), "hourOfDay": observed.hour, "initialLifetimeHours": initial_deadline,
                "unitsLast2h": units2, "unitsLast6h": sum(row[2] for row in tail),
                "householdsLast6h": sum(row[3] for row in tail),
                "idleHours": elapsed - next(row[1] for row in reversed(history) if row[2] > 0),
                "unitsNeeded": moq - quantity, "requiredUnitsPerHour": (moq - quantity) / (deadline - elapsed),
                "retailUnitPaisa": retail, "wholesaleUnitPaisa": wholesale, "platformFeePaisa": 4000,
                "pledgedNetSavingsPaisa": quantity * (retail - wholesale) - participants * 4000,
                "productCategory": category, "packUnit": package, "sectorDensityCategory": density_band(sector),
                "poolState": "FORMING", "isSynthetic": True,
            }
        # At capacity, accept only feasible complete commitments. A household may offer one remaining unit.
        counts = arrivals[age]
        new_members = int(counts.sum())
        joined = int(counts @ (1, 2, 3))
        room = moq - quantity
        if joined > room:
            pledges = rng.permutation(np.repeat([1, 2, 3], counts))
            new_members = int(np.searchsorted(pledges.cumsum(), room) + 1)
            joined = room
        quantity += joined
        participants += new_members
    raise AssertionError("trajectory exceeded the 72-hour cap")
