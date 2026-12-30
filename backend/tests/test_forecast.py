"""Predicting leftovers. The accuracy on real sales is measured by ml/evaluate.py."""
import random
from datetime import date, timedelta

import pytest
from app import forecast
from conftest import SHOP

TODAY = date(2026, 12, 30)
BY_WEEKDAY = [14, 12, 10, 9, 8, 5, 4]  # Monday first


def evenings(count, amount=lambda day: BY_WEEKDAY[day.weekday()]):
    return {TODAY - timedelta(days=n): amount(TODAY - timedelta(days=n)) for n in range(1, count + 1)}


def test_learns_the_pattern_of_the_week():
    for ahead in range(7):
        day = TODAY + timedelta(days=ahead)
        history = {"bun": {d + timedelta(days=ahead): BY_WEEKDAY[(d + timedelta(days=ahead)).weekday()] for d in evenings(60)}}
        guess = forecast.predict(history, day)["items"][0]
        assert abs(guess["expected"] - BY_WEEKDAY[day.weekday()]) <= 2
        assert guess["low"] <= BY_WEEKDAY[day.weekday()] <= guess["high"]


def test_the_model_never_sees_the_future():
    """Changing the answer, or anything after it, must not change the prediction."""
    pick = random.Random(1)
    history = {"bun": evenings(80, lambda day: pick.randint(3, 15))}
    day = TODAY - timedelta(days=20)
    honest = forecast.predict(history, day)
    changed = {"bun": {d: (999 if d >= day else q) for d, q in history["bun"].items()}}
    assert forecast.predict(changed, day) == honest


def test_replay_trains_only_on_earlier_days(monkeypatch):
    rows = forecast.known_evenings({"bun": evenings(60)})
    seen = []
    monkeypatch.setattr(forecast, "fit", lambda used: seen.append(max(r["day"] for r in used)) or [0.0] * 11)
    days = sorted({r["day"] for r in rows})[-10:]
    forecast.replay(rows, days)
    assert all(newest < day for newest, day in zip(seen, days, strict=True))


@pytest.mark.parametrize("count,ready", [(0, False), (27, False), (28, True)])
def test_waits_for_enough_evenings(count, ready):
    assert (forecast.predict({"bun": evenings(count)}, TODAY) is not None) == ready


def test_difficult_histories_do_not_break_it():
    history = {"bun": evenings(60), "new": evenings(3), "zero": evenings(40, lambda day: 0),
               "stopped": {d - timedelta(days=30): q for d, q in evenings(40).items()},
               "mondays": {d: q for d, q in evenings(120).items() if d.weekday() == 0}}
    result = forecast.predict(history, TODAY)
    found = {one["item"]: one for one in result["items"]}
    assert set(found) == {"bun", "zero", "mondays"}  # one is too new, one is no longer sold
    assert found["zero"]["expected"] == 0
    assert all(0 <= one["low"] <= one["expected"] <= one["high"] for one in result["items"])


def test_page_waits_for_data(call, baker, deal):
    assert call(baker, "GET", "/shop/sales/forecast").json == {"ready": False, "evenings_so_far": 1, "evenings_needed": 28}


def test_no_shop_yet(call, new_user):
    assert call(new_user("owner"), "GET", "/shop/sales/forecast").json["ready"] is False


def test_demo_bakery_has_a_prediction(db, call, new_user):
    owner = new_user("owner", demo=True)
    call(owner, "GET", "/shop")
    page = call(owner, "GET", "/shop/sales/forecast").json
    assert page["ready"] and len(page["items"]) == 3
    assert {"title", "image_url", "latest_id", "expected", "low", "high"} <= set(page["items"][0])
    assert 14 <= len(page["evenings"]) <= 28

    # Tonight is listed already in a demo, so the page looks at tomorrow. Without it, at tonight.
    db.execute("update listings set pickup_start = pickup_start - interval '2 days', pickup_end = now() where pickup_end > now()")
    assert call(owner, "GET", "/shop/sales/forecast").json["is_today"] is True


def test_other_bakeries_are_never_used(call, new_user):
    demo, other = new_user("owner", demo=True), new_user("owner")
    call(demo, "GET", "/shop")
    call(other, "PUT", "/shop", SHOP)
    assert call(other, "GET", "/shop/sales/forecast").json["evenings_so_far"] == 0


def test_customers_have_no_forecast(call, buyer):
    assert call(buyer, "GET", "/shop/sales/forecast").status_code == 403
