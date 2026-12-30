"""The bakery's sales page."""
import pytest
from conftest import SHOP, add, reserve


def sales(call, who, days=28):
    return call(who, "GET", f"/shop/sales?days={days}").json


@pytest.fixture
def sold(db, call, buyer, deal):
    """sold(quantity, "2 days") is an order made that long ago, with a price of 200 rupees each."""
    def make(quantity, ago="0 days", status="collected"):
        order = reserve(call, buyer, deal, quantity).json["id"]
        db.execute("update orders set status = %s, created_at = now() - %s::interval where id = %s", [status, ago, order])
        return order
    return make


def test_totals_and_the_period_before(call, baker, sold):
    sold(2)
    sold(1, "40 days")
    totals = {"earned_paise": 40000, "earned_before_paise": None, "items_saved": 2, "orders": 1}
    assert sales(call, baker)["totals"] == totals  # it was open for only part of the earlier period
    sold(1, "70 days")
    assert sales(call, baker)["totals"] == {**totals, "earned_before_paise": 20000}


def test_unpaid_orders_are_not_sales_and_uncollected_food_is_not_saved(call, baker, sold):
    sold(1, status="cancelled")
    sold(1, status="expired")
    sold(1, status="paid")
    totals = sales(call, baker)["totals"]
    assert (totals["orders"], totals["earned_paise"], totals["items_saved"]) == (1, 20000, 0)


@pytest.mark.parametrize("days", [7, 28, 91])
def test_every_day_is_there_even_without_sales(call, baker, sold, days):
    sold(1)
    daily = sales(call, baker, days)["daily"]
    assert len(daily) == days and len({d["day"] for d in daily}) == days
    assert [d["earned_paise"] for d in daily] == [0] * (days - 1) + [20000]


def test_the_day_changes_at_midnight_in_india(db, call, baker, sold):
    order = sold(1)
    # 11:30 pm and 12:30 am in India are the same day in UTC, but not in India.
    db.execute("""update orders set created_at =
                  ((now() at time zone 'Asia/Kolkata')::date - time '00:30') at time zone 'Asia/Kolkata' where id = %s""", [order])
    page = sales(call, baker, 7)
    assert [d["items"] for d in page["daily"]] == [0, 0, 0, 0, 0, 1, 0]
    assert page["hours"] == [{"hour": 23, "orders": 1}]


def test_items_count_only_finished_pickups(db, call, baker, sold):
    sold(3)
    assert sales(call, baker)["items"] == []
    db.execute("update listings set pickup_start = now() - interval '3 hours', pickup_end = now() - interval '1 second'")
    add(call, baker, title="HONEY CAKE ")  # still on sale
    item = sales(call, baker)["items"][0]
    assert (item["listed"], item["sold"], item["earned_paise"]) == (5, 3, 60000)


def test_same_name_is_one_item(db, call, baker, deal):
    add(call, baker, title="HONEY cake")
    db.execute("update listings set pickup_start = now() - interval '3 hours', pickup_end = now() - interval '1 second'")
    assert [i["listed"] for i in sales(call, baker)["items"]] == [10]


def test_another_bakery_sees_nothing(call, new_user, sold):
    sold(1)
    other = new_user("owner")
    call(other, "PUT", "/shop", SHOP)
    page = sales(call, other)
    assert page["totals"]["orders"] == 0 and page["hours"] == [] and page["items"] == []


@pytest.mark.parametrize("days", ["0", "30", "abc", "-7", "999999999999"])
def test_only_offered_periods(call, baker, days):
    path = f"/shop/sales?days={days}"
    assert call(baker, "GET", path).status_code in (200, 400)
    if days != "abc":
        assert call(baker, "GET", path).status_code == 400


def test_customers_have_no_sales_page(call, buyer):
    assert call(buyer, "GET", "/shop/sales").status_code == 403


def test_demo_bakery_has_a_believable_history(db, call, new_user):
    owner = new_user("owner", demo=True)
    call(owner, "GET", "/shop")
    page = sales(call, owner)
    assert len(page["items"]) == 3 and page["totals"]["earned_before_paise"] > 0
    assert all(0 < i["sold"] <= i["listed"] for i in page["items"])
    assert sum(d["earned_paise"] > 0 for d in page["daily"]) >= 27
    assert db.execute("""select count(*) from listings l where quantity_total - quantity_left <>
        (select coalesce(sum(quantity), 0) from orders where listing_id = l.id)""").fetchone()[0] == 0
    assert len(call(owner, "GET", "/shop/orders").json) == 1 + sum(
        1 for o in call(owner, "GET", "/shop/orders").json if o["status"] == "collected")
