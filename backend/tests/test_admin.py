"""Admin decisions, refunds, and who may call what."""
import pytest
from app.gateway import GatewayError
from conftest import SHOP, reserve


@pytest.fixture
def boss(db, new_user):
    user = new_user(name="Admin")
    db.execute("update profiles set role = 'admin' where id = %s", [user])
    return user


def shop_id(call, boss):
    return call(boss, "GET", "/admin").json["shops"][0]["id"]


def decide(call, who, shop, status, **seen):
    return call(who, "PUT", f"/admin/shops/{shop}/status", {**SHOP, "status": status, **seen})


def test_every_address_needs_a_login_except_these(client):
    """A new page that forgets its login check makes this fail."""
    public = {"/api/health", "/api/deals", "/api/deals/<uuid:deal_id>", "/api/bakeries/<uuid:shop_id>",
              "/api/payments/webhook"}
    for rule in client.application.url_map.iter_rules():
        if rule.endpoint == "static" or rule.rule in public:
            continue
        path = rule.rule
        for name in rule.arguments:
            path = path.replace(f"<uuid:{name}>", "00000000-0000-0000-0000-000000000000")
        for method in rule.methods - {"HEAD", "OPTIONS"}:
            assert client.open(path, method=method, json={}).status_code == 401, (method, rule.rule)


def test_only_admins(call, baker, buyer, boss):
    shop = shop_id(call, boss)
    for who in (baker, buyer):
        assert call(who, "GET", "/admin").status_code == 403
        assert decide(call, who, shop, "approved").status_code == 403


def test_approve_suspend_and_log(client, call, baker, boss):
    shop = shop_id(call, boss)
    assert decide(call, boss, shop, "approved").json["shops"][0]["status"] == "approved"
    assert decide(call, boss, shop, "rejected").status_code == 409
    assert decide(call, boss, shop, "suspended").json["shops"][0]["status"] == "suspended"
    log = call(boss, "GET", "/admin").json["log"]
    assert [entry["action"] for entry in log] == ["suspended", "approved"]


@pytest.mark.parametrize("status", ["pending", "admin", None, 5])
def test_bad_status(call, baker, boss, status):
    assert decide(call, boss, shop_id(call, boss), status).status_code == 400


def test_cannot_approve_details_that_changed(call, baker, boss):
    shop = shop_id(call, boss)
    call(baker, "PUT", "/shop", {**SHOP, "name": "Something else"})
    assert decide(call, boss, shop, "approved").status_code == 409
    assert call(baker, "GET", "/shop").json["status"] == "pending"


@pytest.fixture
def late(call, buyer, deal):
    """A payment that arrived after the order was cancelled."""
    order = reserve(call, buyer, deal, 2).json
    path = f"/orders/{order['id']}"
    call(buyer, "POST", path + "/pay")
    proof = call(buyer, "POST", path + "/demo-pay").json
    call(buyer, "POST", path + "/cancel")
    call(buyer, "POST", path + "/verify", proof)
    return order["id"]


def test_refund_once(call, boss, buyer, late):
    assert [r["order_id"] for r in call(boss, "GET", "/admin").json["refunds"]] == [late]
    assert call(boss, "POST", f"/admin/orders/{late}/refund").json["refunds"] == []
    assert call(boss, "POST", f"/admin/orders/{late}/refund").status_code == 409
    assert call(buyer, "GET", f"/orders/{late}").json["payment_status"] == "refunded"


def test_failed_refund_stays_due(client, monkeypatch, call, boss, late):
    def refuse(*_):
        raise GatewayError("no")

    monkeypatch.setattr(client.application.extensions["gateway"], "refund", refuse)
    assert call(boss, "POST", f"/admin/orders/{late}/refund").status_code == 502
    page = call(boss, "GET", "/admin").json
    assert len(page["refunds"]) == 1 and page["log"] == []


def test_totals_count_only_real_sales(db, call, boss, buyer, deal):
    first, _unpaid = reserve(call, buyer, deal, 2).json, reserve(call, buyer, deal, 1)
    db.execute("update orders set status = 'collected' where id = %s", [first["id"]])
    assert call(boss, "GET", "/admin").json["totals"] == {
        "items_saved": 2, "orders": 1, "sales_paise": 40000, "bakeries": 1}


def test_private_answers_are_not_cached(call, boss):
    assert call(boss, "GET", "/admin").headers["Cache-Control"] == "no-store"
