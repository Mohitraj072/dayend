"""Ratings and favourite bakeries."""
import pytest
from conftest import reserve

GOOD = {"stars": 5, "tags": ["fresh", "good_value"]}


def shop_of(client, deal):
    return client.get(f"/api/deals/{deal}").json["shop_id"]


@pytest.fixture
def collected(db, call, deal):
    """collected(customer) is an order that this customer has paid for and picked up."""
    def make(who):
        order = reserve(call, who, deal).json
        db.execute("update orders set status = 'collected' where id = %s", [order["id"]])
        return f"/orders/{order['id']}/review"
    return make


def test_rating_reaches_every_page(client, call, buyer, baker, deal, collected):
    order = call(buyer, "PUT", collected(buyer), GOOD).json
    assert (order["my_stars"], order["my_tags"]) == (5, ["fresh", "good_value"])
    bakery = client.get(f"/api/bakeries/{shop_of(client, deal)}").json
    assert (bakery["rating"], bakery["rating_count"], len(bakery["deals"])) == (5.0, 1, 1)
    assert bakery["tags"] == [{"tag": "fresh", "count": 1}, {"tag": "good_value", "count": 1}]
    assert client.get("/api/deals").json[0]["rating"] == 5.0
    assert call(baker, "GET", "/shop").json["rating_count"] == 1


def test_average_and_changing_your_mind(client, call, new_user, buyer, deal, collected):
    mine = collected(buyer)
    call(buyer, "PUT", mine, {"stars": 1})
    call(buyer, "PUT", mine, {"stars": 4, "tags": ["fresh", "fresh"]})  # replaces the first rating
    other = new_user()
    call(other, "PUT", collected(other), {"stars": 5})
    shown = client.get(f"/api/deals/{deal}").json
    assert (shown["rating"], shown["rating_count"]) == (4.5, 2)


@pytest.mark.parametrize("status", ["reserved", "paid", "expired", "cancelled"])
def test_only_collected_orders_can_be_rated(db, client, call, buyer, deal, status):
    order = reserve(call, buyer, deal).json
    db.execute("update orders set status = %s where id = %s", [status, order["id"]])
    assert call(buyer, "PUT", f"/orders/{order['id']}/review", GOOD).status_code == 409
    assert client.get(f"/api/deals/{deal}").json["rating"] is None


def test_nobody_can_rate_for_someone_else(call, new_user, buyer, baker, collected):
    path = collected(buyer)
    assert call(new_user(), "PUT", path, GOOD).status_code == 404
    assert call(baker, "PUT", path, {"stars": 5}).status_code == 403


@pytest.mark.parametrize("bad", [
    {}, {"stars": 0}, {"stars": 6}, {"stars": 4.5}, {"stars": True}, {"stars": 5, "tags": ["call 98765"]},
    {"stars": 5, "tags": "fresh"}, {"stars": 5, "tags": [["fresh"]]}, {"stars": 5, "tags": None}])
def test_bad_ratings(call, buyer, collected, bad):
    assert call(buyer, "PUT", collected(buyer), bad).status_code == 400


def test_favourites_are_private_and_safe_to_repeat(client, call, new_user, buyer, deal):
    shop = shop_of(client, deal)
    path = f"/bakeries/{shop}/favourite"
    for _ in range(2):
        assert [f["id"] for f in call(buyer, "PUT", path, {"is_favourite": True}).json] == [shop]
    assert call(new_user(), "GET", "/favourites").json == []
    for _ in range(2):
        assert call(buyer, "PUT", path, {"is_favourite": False}).json == []


def test_hidden_bakeries_have_no_page(db, client, call, buyer, baker, deal):
    shop = shop_of(client, deal)
    call(buyer, "PUT", f"/bakeries/{shop}/favourite", {"is_favourite": True})
    db.execute("update shops set status = 'suspended'")
    assert client.get(f"/api/bakeries/{shop}").status_code == 404
    assert call(buyer, "GET", "/favourites").json == []
    assert call(buyer, "PUT", f"/bakeries/{shop}/favourite", {"is_favourite": True}).status_code == 404


def test_demo_bakery_has_no_public_page(call, client, new_user, buyer):
    shop = call(new_user("owner", demo=True), "GET", "/shop").json["id"]
    assert client.get(f"/api/bakeries/{shop}").status_code == 404
    assert call(buyer, "PUT", f"/bakeries/{shop}/favourite", {"is_favourite": True}).status_code == 404


def test_old_demo_ratings_are_deleted(db, client, call, new_user):
    db.execute("update sample_items set is_active = true")
    sample = client.get("/api/deals").json[0]
    visitor = new_user(demo=True)
    order = reserve(call, visitor, sample["id"]).json
    db.execute("update orders set status = 'collected'")
    assert call(visitor, "PUT", f"/orders/{order['id']}/review", GOOD).status_code == 200
    call(visitor, "PUT", f"/bakeries/{sample['shop_id']}/favourite", {"is_favourite": True})
    db.execute("update profiles set created_at = now() - interval '4 days'")
    assert db.execute("select clean_demos()").fetchone()[0] == 1
    assert db.execute("select count(*) from reviews").fetchone()[0] == 0
