"""Predicts how much food a bakery will have left over on its next evening.

The prediction is the average of three guesses:
  1. ridge regression, a weighted sum of a few clues, learned from this bakery's evenings.
     A small penalty keeps the weights from growing too large when there is little data.
  2. the same weekday last week
  3. the average of the last 7 evenings
With only five weeks to learn from, the model alone was no better than last week's number.
The three are wrong in different ways, so their average was wrong by less (see ml/evaluate.py).

This file has no database and no Flask in it, so ml/evaluate.py can test the same code on
real sales from another bakery.
"""
from datetime import timedelta

import numpy as np

LOOK_BACK = 28      # evenings of one item that the clues are made from
MIN_ITEM = 14       # evenings an item needs before we predict it
MIN_SHOP = 28       # evenings a bakery needs: 14 to learn from, and 14 to test on
TRAIN_DAYS = 120    # older evenings are ignored, because habits change
PENALTY = 0.3


def clues(past, day):
    """What we know before the evening starts. `past` is [(date, quantity), ...], oldest first."""
    past = past[-LOOK_BACK:]
    if len(past) < MIN_ITEM:
        return None
    amounts = [quantity for _, quantity in past]
    same_day = [quantity for date, quantity in past if date.weekday() == day.weekday()]
    level = max(sum(amounts) / len(amounts), 0.5)

    # Everything is divided by the item's usual level, so 5 of 10 cakes and 50 of 100
    # buns look alike, and all items can teach one model.
    weekday = [0.0] * 7
    weekday[day.weekday()] = 1.0
    features = weekday + [
        sum(amounts[-3:]) / 3 / level,
        sum(amounts[-7:]) / 7 / level,
        (sum(same_day) / len(same_day) if same_day else level) / level,
        (same_day[-1] if same_day else level) / level,
    ]
    return {"level": level, "features": features,
            "last_week": same_day[-1] if same_day else amounts[-1],
            "average": sum(amounts[-7:]) / 7}


def fit(rows):
    """Ridge regression in closed form: w = (XᵀX + λI)⁻¹ Xᵀy. It learns the difference from the usual level."""
    x = np.array([row["features"] for row in rows])
    y = np.array([row["actual"] / row["level"] - 1 for row in rows])
    return np.linalg.solve(x.T @ x + PENALTY * np.eye(x.shape[1]), x.T @ y)


def guesses(row, weights):
    """The answer of each method, and the one DayEnd uses, in whole items."""
    three = {"model": max(0.0, row["level"] * (1 + float(np.dot(row["features"], weights)))),
             "last_week": row["last_week"], "average": row["average"]}
    return {name: round(value) for name, value in {**three, "dayend": sum(three.values()) / 3}.items()}


def known_evenings(history):
    """One row of clues, with the true answer, for every past evening of every item."""
    rows = []
    for item, evenings in history.items():
        evenings = sorted(evenings.items())
        for i, (day, quantity) in enumerate(evenings):
            row = clues(evenings[:i], day)
            if row:
                rows.append({**row, "item": item, "day": day, "actual": quantity})
    return sorted(rows, key=lambda row: row["day"])


def learn(rows, day):
    """Train on the evenings before this day, and never on the day itself or later."""
    earlier = [row for row in rows if day - timedelta(days=TRAIN_DAYS) <= row["day"] < day]
    return fit(earlier) if earlier else None


def replay(rows, days):
    """Go back in time: for each day, train on what was known then, and guess."""
    tested = []
    for day in days:
        weights = learn(rows, day)
        if weights is not None:
            tested += [{**row, "guess": guesses(row, weights)} for row in rows if row["day"] == day]
    return tested


def error(tested, method):
    """How many items a guess is wrong by, on average."""
    return float(np.mean([abs(row["guess"][method] - row["actual"]) for row in tested]))


def predict(history, day):
    """history is {item: {date: quantity left over}}. Returns None until there is enough to learn from."""
    history = {item: {d: q for d, q in evenings.items() if d < day} for item, evenings in history.items()}
    if len({d for evenings in history.values() for d in evenings}) < MIN_SHOP:
        return None
    rows = known_evenings(history)
    weights = learn(rows, day)
    # What would we have said on each of the last evenings? This is how wrong we usually are.
    tested = replay(rows, sorted({row["day"] for row in rows})[-28:])
    if weights is None or not tested:
        return None

    items = []
    for item, evenings in history.items():
        past = sorted(evenings.items())
        row = clues(past, day)
        if row is None or past[-1][0] < day - timedelta(days=14):  # no longer sold
            continue
        mine = [one for one in tested if one["item"] == item] or tested
        # 8 evenings out of 10 were wrong by this much or less.
        margin = int(np.ceil(np.quantile([abs(one["guess"]["dayend"] - one["actual"]) for one in mine], 0.8)))
        guess = guesses(row, weights)["dayend"]
        items.append({"item": item, "expected": guess, "low": max(0, guess - margin), "high": guess + margin})

    evenings = {}
    for row in tested:
        total = evenings.setdefault(row["day"], {"day": row["day"].isoformat(), "actual": 0, "guess": 0})
        total["actual"] += row["actual"]
        total["guess"] += row["guess"]["dayend"]
    return {
        "items": sorted(items, key=lambda one: -one["expected"]),
        "error": round(error(tested, "dayend"), 1),
        "error_last_week": round(error(tested, "last_week"), 1),
        "evenings": list(evenings.values()),
    }
