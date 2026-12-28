"""Paying for a reserved order."""
import psycopg
from flask import Blueprint, abort, current_app, g, jsonify, request

from . import validate
from .auth import role_required
from .customer import db, find_order, release_unpaid
from .gateway import GatewayError

payments = Blueprint("payments", __name__)


def gateway():
    return current_app.extensions["gateway"]


def find_payment(order_id):
    return db().one(
        """select p.razorpay_order_id as gateway_order, p.amount_paise, p.status
           from payments p join orders o on o.id = p.order_id
           where o.id = %s and o.customer_id = %s""",
        [order_id, g.user_id],
    )


@payments.post("/orders/<uuid:order_id>/pay")
@role_required("customer")
def start(order_id):
    """Create the payment. The amount comes from our database, never from the browser."""
    release_unpaid()
    order = find_order(order_id)
    if order["status"] != "reserved":
        abort(409, "This order is no longer waiting for payment.")
    payment = find_payment(order_id)
    if payment is None:
        try:
            gateway_order = gateway().create_order(order["total_paise"], str(order_id))
        except GatewayError as error:
            current_app.logger.error("Payment provider: %s", error)
            abort(502, "The payment service is not responding. Try again in a minute.")
        # If two clicks arrive together, the first one wins and both use its payment.
        db().one(
            """insert into payments (order_id, razorpay_order_id, amount_paise) values (%s, %s, %s)
               on conflict (order_id) do nothing returning id""",
            [order_id, gateway_order, order["total_paise"]],
        )
        payment = find_payment(order_id)
    return jsonify(provider=gateway().name, key_id=gateway().key_id,
                   gateway_order=payment["gateway_order"], amount_paise=payment["amount_paise"])


@payments.post("/orders/<uuid:order_id>/verify")
@role_required("customer")
def verify(order_id):
    """The browser says it paid. Believe it only if the provider's signature is right."""
    data = validate.body()
    payment_id = validate.text(data, "payment_id", "Payment", 1, 100)
    signature = validate.text(data, "signature", "Signature", 1, 200)
    payment = find_payment(order_id)
    if payment is None:
        abort(404, "We could not find this payment.")
    if not gateway().is_genuine(payment["gateway_order"], payment_id, signature):
        abort(400, "This payment could not be verified.")
    db().one("select confirm_payment(%s, %s, %s)",
             [payment["gateway_order"], payment_id, payment["amount_paise"]])
    return jsonify(find_order(order_id))


@payments.post("/orders/<uuid:order_id>/demo-pay")
@role_required("customer")
def demo_pay(order_id):
    """Stands in for Razorpay's payment window. Does not exist when Razorpay is on."""
    if gateway().name != "demo":
        abort(404)
    payment = find_payment(order_id)
    if payment is None:
        abort(404, "We could not find this payment.")
    return jsonify(gateway().pay(payment["gateway_order"]))


@payments.post("/payments/webhook")
def webhook():
    """Razorpay calls this itself, so a payment counts even if the customer's browser closed."""
    signature = request.headers.get("X-Razorpay-Signature", "")
    if gateway().name != "razorpay" or not gateway().is_genuine_webhook(request.get_data(), signature):
        abort(400, "Invalid signature.")
    event = validate.body()
    if event.get("event") == "payment.captured":
        try:
            paid = event["payload"]["payment"]["entity"]
            db().one("select confirm_payment(%s, %s, %s)", [paid["order_id"], paid["id"], paid["amount"]])
        except (KeyError, TypeError, psycopg.errors.RaiseException) as error:
            # Answer "ok" so Razorpay does not keep repeating a message we cannot use.
            current_app.logger.error("Webhook ignored: %r", error)
    return jsonify(status="ok")
