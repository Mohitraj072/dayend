"""Browsing, reserving and cancelling."""
import pytest
from conftest import add


@pytest.fixture
def deal(db, baker, call):
    db.execute("update shops set status = 'approved'")
    return add(call, baker)["id"]


@pytest.fixture
def buyer(new_user):
    return new_user()


def reserve(call, who, deal, quantity=1):
    return call(who, "POST", "/orders", {"listing_id": deal, "quantity": quantity})


def left(client, deal):
    return client.get(f"/api/deals/{deal}").json["quantity_left"]


def test_anyone_can_browse(client, deal):
    deals = client.get("/api/deals").json
    assert [d["id"] for d in deals] == [deal]
    assert "fssai_license" not in deals[0] and "owner_id" not in deals[0]


@pytest.mark.parametrize("change", [
    "update shops set status = 'pending'", "update listings set is_active = false",
    "update listings set quantity_left = 0",
    "update listings set pickup_start = now() - interval '2 hours', pickup_end = now() - interval '1 hour'"])
def test_unavailable_deals_are_hidden(db, client, deal, change):
    db.execute(change)
    assert client.get("/api/deals").json == []


def test_reserve(client, call, buyer, deal):
    order = reserve(call, buyer, deal, 2)
    assert order.status_code == 201
    assert (order.json["status"], order.json["total_paise"]) == ("reserved", 40000)
    assert 590 <= order.json["seconds_left"] <= 600
    assert order.json["pickup_code"] is None
    assert left(client, deal) == 3
    assert [o["id"] for o in call(buyer, "GET", "/orders").json] == [order.json["id"]]


def test_pickup_code_appears_only_after_payment(db, call, buyer, deal):
    path = f"/orders/{reserve(call, buyer, deal).json['id']}"
    db.execute("update orders set status = 'paid'")
    assert call(buyer, "GET", path).json["pickup_code"]


def test_must_log_in_as_a_customer(client, call, baker, deal):
    assert client.post("/api/orders", json={"listing_id": deal, "quantity": 1}).status_code == 401
    assert reserve(call, baker, deal).status_code == 403


def test_not_enough_left(call, buyer, deal):
    assert reserve(call, buyer, deal, 6).status_code == 409


@pytest.mark.parametrize("quantity", [0, -1, 11, "2", 1.5, None])
def test_bad_quantity(call, buyer, deal, quantity):
    assert reserve(call, buyer, deal, quantity).status_code == 400


@pytest.mark.parametrize("listing", ["hello", None, 5])
def test_bad_listing(call, buyer, listing):
    assert reserve(call, buyer, listing).status_code == 400


def test_only_two_unpaid_orders(call, buyer, deal):
    assert [reserve(call, buyer, deal).status_code for _ in range(3)] == [201, 201, 409]


def test_cancel_returns_the_food_once(client, call, buyer, deal):
    path = f"/orders/{reserve(call, buyer, deal, 2).json['id']}/cancel"
    assert call(buyer, "POST", path).json["status"] == "cancelled"
    assert call(buyer, "POST", path).status_code == 409
    assert left(client, deal) == 5


def test_paid_order_cannot_be_cancelled(db, call, buyer, deal):
    path = f"/orders/{reserve(call, buyer, deal).json['id']}/cancel"
    db.execute("update orders set status = 'paid'")
    assert call(buyer, "POST", path).status_code == 409


def test_unpaid_order_expires_when_someone_looks(db, client, call, buyer, deal):
    order = reserve(call, buyer, deal, 5).json
    db.execute("update orders set expires_at = now() - interval '1 second'")
    assert left(client, deal) == 5
    assert call(buyer, "GET", f"/orders/{order['id']}").json["status"] == "expired"


def test_cannot_see_or_cancel_someone_elses_order(call, buyer, new_user, deal):
    path = f"/orders/{reserve(call, buyer, deal).json['id']}"
    other = new_user()
    assert call(other, "GET", path).status_code == 404
    assert call(other, "POST", path + "/cancel").status_code == 404
