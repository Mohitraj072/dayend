"""Sample bakeries and private demo accounts."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import psycopg
import pytest
from conftest import SHOP, URL, item, reserve


@pytest.fixture
def samples(db, client):
    db.execute("update sample_items set is_active = true")
    return client.get("/api/deals").json


def pay(call, who, order):
    path = f"/orders/{order['id']}"
    call(who, "POST", path + "/pay")
    return call(who, "POST", path + "/verify", call(who, "POST", path + "/demo-pay").json).json


def test_samples_are_always_on_sale(db, client, samples):
    assert len(samples) == 6 and all(d["is_sample"] and d["available"] for d in samples)
    assert len(client.get("/api/deals").json) == 6  # opening the page again adds nothing
    db.execute("""update listings set pickup_start = now() - interval '9 hours',
                  pickup_end = now() - interval '1 hour'""")
    assert len(client.get("/api/deals").json) == 6  # a new evening


def test_samples_are_added_once_when_many_people_arrive(db):
    db.execute("update sample_items set is_active = true")

    def visit(_):
        with psycopg.connect(URL, autocommit=True) as conn:
            conn.execute("select refresh_samples()")

    with ThreadPoolExecutor(10) as pool:
        list(pool.map(visit, range(10)))
    assert db.execute("select count(*) from listings").fetchone()[0] == 6


def test_sample_stock_is_topped_up(db, client, samples):
    db.execute("update listings set quantity_left = 0")
    assert [d["quantity_left"] for d in client.get("/api/deals").json] == [8] * 6


def test_real_food_comes_first(client, deal, samples):
    assert [d["is_sample"] for d in client.get("/api/deals").json] == [False] + [True] * 6


def test_demo_customer_full_journey(call, new_user, samples):
    visitor = new_user(demo=True)
    order = reserve(call, visitor, samples[0]["id"]).json
    path = f"/orders/{order['id']}/sample-pickup"
    assert call(visitor, "POST", path).status_code == 409  # not paid
    assert pay(call, visitor, order)["status"] == "paid"
    assert call(new_user(), "POST", path).status_code == 404
    assert call(visitor, "POST", path).json["status"] == "collected"


def test_demo_customer_cannot_take_real_food(call, new_user, deal):
    assert reserve(call, new_user(demo=True), deal).status_code == 403


def test_real_orders_cannot_skip_the_scan(call, buyer, deal):
    order = reserve(call, buyer, deal).json
    pay(call, buyer, order)
    assert call(buyer, "POST", f"/orders/{order['id']}/sample-pickup").status_code == 409


def test_demo_bakery_is_ready_and_private(call, client, new_user, buyer):
    owner = new_user("owner", demo=True)
    shop = call(owner, "GET", "/shop").json
    assert (shop["kind"], shop["status"]) == ("demo", "approved")
    assert call(owner, "GET", "/shop").json["id"] == shop["id"]
    items = call(owner, "GET", "/shop/items").json
    assert len([i for i in items if datetime.fromisoformat(i["pickup_end"]) > datetime.now(timezone.utc)]) == 2
    assert call(owner, "POST", "/shop/items", item(title="Rude words")).status_code == 201
    assert client.get("/api/deals").json == []
    assert client.get(f"/api/deals/{items[0]['id']}").status_code == 404
    assert reserve(call, buyer, items[0]["id"]).status_code == 403


def test_demo_bakery_can_scan_its_waiting_order(call, new_user):
    owner = new_user("owner", demo=True)
    call(owner, "GET", "/shop")
    waiting = call(owner, "GET", "/shop/orders").json[0]
    assert call(owner, "POST", "/shop/collect", {"code": waiting["demo_code"]}).json["status"] == "collected"


def test_real_bakery_never_sees_the_code(call, baker, buyer, deal):
    pay(call, buyer, reserve(call, buyer, deal).json)
    assert call(baker, "GET", "/shop/orders").json[0]["demo_code"] is None


def test_demo_owner_can_never_make_a_public_shop(db, call, new_user):
    owner = new_user("owner", demo=True)
    assert call(owner, "PUT", "/shop", SHOP).json["kind"] == "demo"
    assert call(owner, "PUT", "/shop", {**SHOP, "name": "Other"}).json["kind"] == "demo"


def test_demo_owner_cannot_upload_pictures(db, new_user):
    owner = new_user("owner", demo=True)
    db.execute("select set_config('test.user_id', %s, false)", [owner])
    assert db.execute("select is_shop_owner()").fetchone()[0] is False


def test_admin_sees_only_real_business(db, call, new_user, samples):
    boss, visitor, owner = new_user(), new_user(demo=True), new_user("owner", demo=True)
    db.execute("update profiles set role = 'admin' where id = %s", [boss])
    pay(call, visitor, reserve(call, visitor, samples[0]["id"]).json)
    call(owner, "GET", "/shop")
    page = call(boss, "GET", "/admin").json
    assert page["shops"] == [] and page["totals"]["orders"] == 0 and page["totals"]["bakeries"] == 0


def test_old_demos_are_deleted_and_nothing_else(db, call, new_user, samples, buyer):
    visitor, owner, fresh = new_user(demo=True), new_user("owner", demo=True), new_user(demo=True)
    pay(call, visitor, reserve(call, visitor, samples[0]["id"]).json)
    kept = reserve(call, buyer, samples[1]["id"]).json
    call(owner, "GET", "/shop")
    db.execute("update profiles set created_at = now() - interval '4 days' where id = any(%s::uuid[])",
               [[visitor, owner, buyer]])
    assert db.execute("select clean_demos()").fetchone()[0] == 2
    left = {str(row[0]) for row in db.execute("select id from auth.users")}
    assert left == {fresh, buyer}
    assert db.execute("select count(*) from shops where kind = 'demo'").fetchone()[0] == 0
    assert call(buyer, "GET", f"/orders/{kept['id']}").status_code == 200
