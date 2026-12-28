"""What bakery owners can and cannot do."""
from datetime import datetime, timedelta, timezone

import pytest
from conftest import SUPABASE

SHOP = {"name": "Iyengar Bakery", "address": "12 Main Road, Kumaraswamy Layout, Bengaluru",
        "fssai_license": "12345678901234", "latitude": 12.9, "longitude": 77.56}


def item(**changes):
    now = datetime.now(timezone.utc).replace(microsecond=0)
    return {"title": "Honey cake", "description": "", "is_veg": True, "image_url": None,
            "original_price_paise": 50000, "sale_price_paise": 20000, "quantity_total": 5,
            "pickup_start": now.isoformat(), "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "best_before": (now + timedelta(days=1)).isoformat(), **changes}


@pytest.fixture
def baker(new_user, call):
    user = new_user("owner")
    assert call(user, "PUT", "/shop", SHOP).status_code == 200
    return user


def add(call, baker, **changes):
    response = call(baker, "POST", "/shop/items", item(**changes))
    assert response.status_code == 201, response.json
    return response.json


def test_customers_cannot_use_owner_pages(new_user, call):
    customer = new_user("customer")
    for method, path in [("GET", "/shop"), ("PUT", "/shop"), ("GET", "/shop/items"), ("POST", "/shop/items")]:
        assert call(customer, method, path, {}).status_code == 403


def test_shop_starts_pending_even_if_the_owner_sends_a_status(new_user, call):
    user = new_user("owner")
    assert call(user, "GET", "/shop").json is None
    assert call(user, "PUT", "/shop", {**SHOP, "status": "approved"}).json["status"] == "pending"


@pytest.mark.parametrize("change,expected", [
    ({"latitude": 12.95}, "approved"), ({"name": "New Name"}, "pending"),
    ({"fssai_license": "99999999999999"}, "pending")])
def test_important_changes_need_approval_again(db, baker, call, change, expected):
    db.execute("update shops set status = 'approved'")
    assert call(baker, "PUT", "/shop", {**SHOP, **change}).json["status"] == expected


def test_suspended_shop_cannot_reset_itself_or_sell(db, baker, call):
    db.execute("update shops set status = 'suspended'")
    assert call(baker, "PUT", "/shop", {**SHOP, "name": "Other"}).json["status"] == "suspended"
    assert call(baker, "POST", "/shop/items", item()).status_code == 403


@pytest.mark.parametrize("change", [
    {"fssai_license": "123"}, {"fssai_license": "abcdefghijklmn"}, {"name": " "}, {"address": None},
    {"latitude": None}, {"latitude": 200}])
def test_bad_shop_details(new_user, call, change):
    assert call(new_user("owner"), "PUT", "/shop", {**SHOP, **change}).status_code == 400


def test_need_a_shop_before_items(new_user, call):
    assert call(new_user("owner"), "POST", "/shop/items", item()).status_code == 403


def test_add_and_list(baker, call):
    saved = add(call, baker)
    assert saved["quantity_left"] == 5
    assert [i["id"] for i in call(baker, "GET", "/shop/items").json] == [saved["id"]]


PAST = "2020-01-01T10:00:00+00:00"


@pytest.mark.parametrize("change", [
    {"sale_price_paise": 50000}, {"sale_price_paise": 0}, {"sale_price_paise": "200"},
    {"quantity_total": 0}, {"quantity_total": True}, {"quantity_total": 2.5}, {"is_veg": "yes"},
    {"pickup_end": PAST}, {"pickup_start": PAST, "pickup_end": PAST}, {"best_before": PAST},
    {"pickup_start": "2026-12-28T20:00"}, {"pickup_start": None}, {"title": "x"},
    {"image_url": "https://evil.example/a.jpg"},
    {"image_url": f"{SUPABASE}/storage/v1/object/public/food-photos/someone-else/{'a' * 36}.jpg"}])
def test_bad_items(baker, call, change):
    assert call(baker, "POST", "/shop/items", item(**change)).status_code == 400


def test_own_photo_is_accepted(baker, call):
    url = f"{SUPABASE}/storage/v1/object/public/food-photos/{baker}/{'a' * 36}.jpg"
    assert add(call, baker, image_url=url)["image_url"] == url


def test_another_bakery_cannot_see_or_change_my_item(baker, new_user, call):
    mine = f"/shop/items/{add(call, baker)['id']}"
    other = new_user("owner")
    call(other, "PUT", "/shop", SHOP)
    assert call(other, "GET", mine).status_code == 404
    assert call(other, "PUT", mine, item()).status_code == 404
    assert call(other, "PUT", mine + "/active", {"is_active": False}).status_code == 404
    assert call(other, "GET", "/shop/items").json == []


def test_edit_after_orders(db, baker, new_user, call):
    db.execute("update shops set status = 'approved'")
    original = item()
    saved = call(baker, "POST", "/shop/items", original).json
    path = f"/shop/items/{saved['id']}"
    db.execute("select reserve_listing(%s, %s, 2)", [new_user(), saved["id"]])

    assert call(baker, "PUT", path, {**original, "quantity_total": 1}).status_code == 409
    assert call(baker, "PUT", path, {**original, "title": "Plum cake"}).status_code == 409
    changed = call(baker, "PUT", path, {**original, "quantity_total": 10, "sale_price_paise": 15000}).json
    assert (changed["quantity_total"], changed["quantity_left"]) == (10, 8)
    assert db.execute("select total_paise from orders").fetchone()[0] == 40000  # the old bill is unchanged


def test_stop_selling_blocks_new_orders(db, baker, new_user, call):
    db.execute("update shops set status = 'approved'")
    saved = add(call, baker)
    assert call(baker, "PUT", f"/shop/items/{saved['id']}/active", {"is_active": False}).json["is_active"] is False
    with pytest.raises(Exception, match="NOT_AVAILABLE"):
        db.execute("select reserve_listing(%s, %s, 1)", [new_user(), saved["id"]])
