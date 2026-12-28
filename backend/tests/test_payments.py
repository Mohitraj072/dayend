"""Paying, faking payments, and collecting."""
import json

import pytest
from app.gateway import RazorpayGateway, choose_gateway, sign
from conftest import SHOP, reserve


@pytest.fixture
def order(call, buyer, deal):
    return reserve(call, buyer, deal, 2).json


def pay(call, buyer, order):
    path = f"/orders/{order['id']}"
    assert call(buyer, "POST", path + "/pay").status_code == 200
    return call(buyer, "POST", path + "/verify", call(buyer, "POST", path + "/demo-pay").json)


def test_amount_comes_from_the_server(call, buyer, order):
    started = call(buyer, "POST", f"/orders/{order['id']}/pay", {"amount_paise": 1}).json
    assert (started["provider"], started["amount_paise"]) == ("demo", 40000)


def test_clicking_pay_twice_uses_one_payment(db, call, buyer, order):
    path = f"/orders/{order['id']}/pay"
    assert call(buyer, "POST", path).json == call(buyer, "POST", path).json
    assert db.execute("select count(*) from payments").fetchone()[0] == 1


def test_paying_shows_the_pickup_code(call, buyer, order):
    paid = pay(call, buyer, order).json
    assert (paid["status"], paid["payment_status"]) == ("paid", "captured")
    assert paid["pickup_code"]


def test_fake_payments_are_rejected(call, buyer, new_user, order):
    path = f"/orders/{order['id']}"
    call(buyer, "POST", path + "/pay")
    real = call(buyer, "POST", path + "/demo-pay").json
    for fake in [{"payment_id": "pay_1", "signature": "0" * 64}, {**real, "payment_id": "other"},
                 {**real, "signature": "é"}]:
        assert call(buyer, "POST", path + "/verify", fake).status_code == 400
    assert call(new_user(), "POST", path + "/verify", real).status_code == 404
    assert call(buyer, "GET", path).json["status"] == "reserved"


def test_signature_from_one_order_does_not_pay_another(call, buyer, deal, order):
    second = reserve(call, buyer, deal).json
    for one in (order, second):
        call(buyer, "POST", f"/orders/{one['id']}/pay")
    signed = call(buyer, "POST", f"/orders/{order['id']}/demo-pay").json
    assert call(buyer, "POST", f"/orders/{second['id']}/verify", signed).status_code == 400


def test_late_payment_is_due_a_refund(db, call, buyer, order):
    path = f"/orders/{order['id']}"
    call(buyer, "POST", path + "/pay")
    signed = call(buyer, "POST", path + "/demo-pay").json
    call(buyer, "POST", path + "/cancel")
    late = call(buyer, "POST", path + "/verify", signed).json
    assert (late["status"], late["payment_status"], late["pickup_code"]) == ("cancelled", "refund_due", None)
    assert call(buyer, "POST", path + "/pay").status_code == 409


# ---------- Razorpay itself ----------

@pytest.fixture
def razorpay(client, monkeypatch):
    gateway = RazorpayGateway("rzp_test_abc", "key-secret", "hook-secret")
    monkeypatch.setattr(gateway, "create_order", lambda amount, receipt: "order_1")
    client.application.extensions["gateway"] = gateway
    return gateway


def send_webhook(client, secret="hook-secret", amount=40000):
    body = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": {
        "id": "pay_1", "order_id": "order_1", "amount": amount}}}}).encode()
    return client.post("/api/payments/webhook", data=body, content_type="application/json",
                       headers={"X-Razorpay-Signature": sign(secret, body)})


def test_razorpay_signature(razorpay, call, buyer, order):
    path = f"/orders/{order['id']}"
    assert call(buyer, "POST", path + "/pay").json["key_id"] == "rzp_test_abc"
    assert call(buyer, "POST", path + "/demo-pay").status_code == 404
    signed = {"payment_id": "pay_1", "signature": sign("key-secret", "order_1|pay_1")}
    assert call(buyer, "POST", path + "/verify", signed).json["status"] == "paid"


def test_webhook_works_without_the_browser_and_can_repeat(razorpay, client, call, buyer, order):
    path = f"/orders/{order['id']}"
    call(buyer, "POST", path + "/pay")
    assert send_webhook(client, secret="wrong").status_code == 400
    assert send_webhook(client, amount=100).status_code == 200
    assert call(buyer, "GET", path).json["status"] == "reserved"  # wrong amount changes nothing
    assert [send_webhook(client).status_code for _ in range(2)] == [200, 200]
    assert call(buyer, "GET", path).json["status"] == "paid"


def test_webhook_is_closed_in_demo_mode(client):
    assert send_webhook(client).status_code == 400


def test_live_keys_are_refused():
    with pytest.raises(ValueError):
        choose_gateway({"RAZORPAY_KEY_ID": "rzp_live_abc", "RAZORPAY_KEY_SECRET": "x", "DATABASE_URL": ""})


# ---------- Pickup ----------

def collect(call, who, code):
    return call(who, "POST", "/shop/collect", {"code": code})


@pytest.mark.parametrize("shorten", [False, True])
def test_collect_once(call, buyer, baker, order, shorten):
    code = pay(call, buyer, order).json["pickup_code"]
    typed = f"{code[:4]} {code[4:8]}".upper() if shorten else code
    done = collect(call, baker, typed)
    assert (done.json["status"], done.json["customer_name"], done.json["quantity"]) == ("collected", "Ravi", 2)
    assert collect(call, baker, typed).json["error"] == "This order was already collected."
    assert call(buyer, "GET", f"/orders/{order['id']}").json["status"] == "collected"


def test_unpaid_order_cannot_be_collected(db, call, baker, order):
    code = db.execute("select pickup_code::text from orders").fetchone()[0]
    assert collect(call, baker, code).status_code == 404


def test_another_bakery_cannot_collect(call, buyer, new_user, order):
    other = new_user("owner")
    call(other, "PUT", "/shop", SHOP)
    code = pay(call, buyer, order).json["pickup_code"]
    assert collect(call, other, code).status_code == 404
    assert call(other, "GET", "/shop/orders").json == []


@pytest.mark.parametrize("code", ["", "hello", "zzzzzzzz", "%%%%%%%%", None, "123456789"])
def test_nonsense_codes(call, baker, code):
    assert collect(call, baker, code).status_code == 400


def test_owner_sees_paid_orders_but_never_the_code(call, buyer, baker, order):
    assert call(baker, "GET", "/shop/orders").json == []
    pay(call, buyer, order)
    orders = call(baker, "GET", "/shop/orders").json
    assert [o["id"] for o in orders] == [order["id"]]
    assert "pickup_code" not in orders[0]
