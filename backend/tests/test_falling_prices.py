"""Prices that fall by themselves through the evening."""
from datetime import datetime, timedelta, timezone

import pytest
from conftest import add, item, reserve

RUPEES_100, RUPEES_60 = 10000, 6000


def price(db, minutes, first=RUPEES_100, lowest=RUPEES_60, length=270):
    """The price some minutes after pickup starts, when pickup lasts `length` minutes."""
    return db.execute(
        """select price_at(%s, %s, t, t + %s * interval '1 minute', t + %s * interval '1 minute')
           from (select timestamptz '2026-12-30 18:00+05:30' as t) as x""",
        [first, lowest, length, minutes]).fetchone()[0]


def test_price_falls_every_half_hour(db):
    # 6:00 to 10:30 pm has 9 half hours, so 8 drops of 5 rupees.
    assert [price(db, m) // 100 for m in range(0, 270, 30)] == [100, 95, 90, 85, 80, 75, 70, 65, 60]


@pytest.mark.parametrize("minutes,expected", [(-600, 100), (29.9, 100), (30, 95), (240, 60), (9999, 60)])
def test_price_never_leaves_its_limits(db, minutes, expected):
    assert price(db, minutes) == expected * 100


def test_middle_prices_are_whole_rupees_and_only_go_down(db):
    prices = [price(db, m, first=9950, lowest=3333, length=400) for m in range(0, 400, 10)]
    assert prices[0] == 9950 and prices[-1] == 3333
    assert prices == sorted(prices, reverse=True)
    assert all(p % 100 == 0 for p in prices if p not in (9950, 3333))


def test_fixed_price_stays(db):
    assert price(db, 200, lowest=None) == RUPEES_100


def test_largest_allowed_price_does_not_overflow(db):
    assert price(db, 4000, first=10_000_000, lowest=100, length=4320) > 100


@pytest.fixture
def falling(db, baker, call):
    db.execute("update shops set status = 'approved'")
    start = datetime.now(timezone.utc) - timedelta(minutes=70)  # two drops ago
    return add(call, baker, sale_price_paise=RUPEES_100, lowest_price_paise=RUPEES_60,
               pickup_start=start.isoformat(), pickup_end=(start + timedelta(minutes=270)).isoformat())


def test_customer_sees_and_pays_the_price_now(client, call, buyer, falling):
    seen = client.get(f"/api/deals/{falling['id']}").json
    assert seen["sale_price_paise"] == 9000
    assert [s["price_paise"] // 100 for s in seen["price_steps"]] == [100, 95, 90, 85, 80, 75, 70, 65, 60]
    assert "lowest_price_paise" not in seen
    assert reserve(call, buyer, falling["id"], 2).json["total_paise"] == 18000


def test_a_drop_does_not_change_an_order_already_made(db, client, call, buyer, falling):
    order = reserve(call, buyer, falling["id"]).json
    db.execute("update listings set pickup_start = pickup_start - interval '30 minutes'")
    assert client.get(f"/api/deals/{falling['id']}").json["sale_price_paise"] < 9000
    assert call(buyer, "GET", f"/orders/{order['id']}").json["total_paise"] == 9000


def test_steps_that_round_to_the_same_price_are_shown_once(client, call, baker, falling):
    now = datetime.now(timezone.utc)
    deal = add(call, baker, sale_price_paise=2000, lowest_price_paise=1800, pickup_start=now.isoformat(),
               pickup_end=(now + timedelta(hours=5)).isoformat())
    steps = [s["price_paise"] for s in client.get(f"/api/deals/{deal['id']}").json["price_steps"]]
    assert steps == [2000, 1900, 1800]


def test_ordinary_deals_have_no_steps(client, deal):
    assert client.get(f"/api/deals/{deal}").json["price_steps"] is None


def test_owner_sees_both_prices(falling):
    assert (falling["sale_price_paise"], falling["lowest_price_paise"], falling["current_price_paise"]) == (10000, 6000, 9000)


@pytest.mark.parametrize("change", [
    {"lowest_price_paise": 20000}, {"lowest_price_paise": 0}, {"lowest_price_paise": "100"},
    {"lowest_price_paise": 9000, "pickup_end": (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()}])
def test_bad_falling_prices(call, baker, change):
    assert call(baker, "POST", "/shop/items", item(**change)).status_code == 400


def test_owner_can_turn_it_off(call, baker, falling):
    fixed = item(sale_price_paise=8000, pickup_start=falling["pickup_start"], pickup_end=falling["pickup_end"])
    saved = call(baker, "PUT", f"/shop/items/{falling['id']}", fixed).json
    assert saved["lowest_price_paise"] is None and saved["current_price_paise"] == 8000
