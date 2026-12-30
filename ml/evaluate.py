"""Tests DayEnd's prediction on real sales from a French bakery (January 2021 to September 2022).

The data is "French bakery daily sales" by Matthieu Gimbert on Kaggle. Download it and run:

    python ml/evaluate.py "Bakery sales.csv"

It is a stand-in: it records what was SOLD each day, not what was left over, because no public
data on leftovers was found. The question is the same shape, though: how many of this item, on this day?
"""
import csv
import random
import sys
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parents[1] / "backend"))
from app import forecast  # noqa: E402

TEST_FROM = date(2022, 1, 1)  # the penalty and the averaging were chosen on 2021, so only 2022 counts


def load(path, items=20):
    sold = defaultdict(Counter)
    with open(path, encoding="utf-8") as file:
        for row in csv.DictReader(file):
            if row["article"] != "COUPE":  # slicing a loaf, not a product
                sold[row["article"]][date.fromisoformat(row["date"])] += int(float(row["Quantity"]))
    best = sorted(sold, key=lambda name: -sum(sold[name].values()))[:items]
    return {name: {day: max(0, n) for day, n in sold[name].items()} for name in best}


def report(title, tested):
    average = np.mean([row["actual"] for row in tested])
    print(f"\n{title}\n{len(tested)} predictions. An average item sold {average:.1f} a day.")
    for name, label in [("dayend", "DayEnd (average of the three below)"), ("model", "Ridge regression"),
                        ("last_week", "Same day last week"), ("average", "Average of last 7")]:
        wrong = forecast.error(tested, name)
        print(f"  {label:36} wrong by {wrong:.2f} items on average ({wrong / average:.1%})")
    better = 1 - forecast.error(tested, "dayend") / forecast.error(tested, "last_week")
    print(f"  DayEnd's error is {better:.0%} smaller than repeating last week's number.")


def small_bakeries(sold, days, count=400, items=4, evenings=63):
    """Pretend to be a new, small bakery: a few random items and nine weeks of history."""
    pick, tested, inside = random.Random(7), [], []
    for _ in range(count):
        day = pick.choice(days)
        first = day - timedelta(days=evenings)
        chosen = pick.sample(sorted(sold), items)
        history = {name: {d: n for d, n in sold[name].items() if first <= d <= day} for name in chosen}
        tested += forecast.replay(forecast.known_evenings(history), [day])
        for one in (forecast.predict(history, day) or {"items": []})["items"]:
            if day in sold[one["item"]]:
                inside.append(one["low"] <= sold[one["item"]][day] <= one["high"])
    return tested, np.mean(inside)


def main(path):
    sold = load(path)
    rows = forecast.known_evenings(sold)
    days = sorted({row["day"] for row in rows if row["day"] >= TEST_FROM})
    print(f"Tested on {len(days)} days, {days[0]} to {days[-1]}. Every prediction uses earlier days only.")
    report("The whole bakery: 20 items, up to 120 days to learn from", forecast.replay(rows, days))
    tested, inside = small_bakeries(sold, days)
    report("Small bakeries: 4 items, 9 weeks to learn from", tested)
    print(f"  The real number was inside the range we show {inside:.0%} of the time.")


if __name__ == "__main__":
    main(sys.argv[1])
