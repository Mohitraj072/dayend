"""Payment providers.

Razorpay is used when its TEST keys are in backend/.env. Without keys, a demo
provider takes its place. Both follow the same steps: the server creates a
payment order, the customer pays, and the server checks a signature that only
the provider could have made.
"""
import base64
import hashlib
import hmac
import json
import urllib.error
import urllib.request
from uuid import uuid4


class GatewayError(Exception):
    """The provider did not answer or refused the request."""


def sign(secret, message):
    if isinstance(message, str):
        message = message.encode()
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


class Gateway:
    secret = ""

    def is_genuine(self, gateway_order, payment_id, signature):
        """True only if the provider signed this exact order and payment."""
        expected = sign(self.secret, f"{gateway_order}|{payment_id}")
        return hmac.compare_digest(expected.encode(), signature.encode())


class RazorpayGateway(Gateway):
    name = "razorpay"

    def __init__(self, key_id, key_secret, webhook_secret=""):
        if not key_id.startswith("rzp_test_"):
            raise ValueError("DayEnd is a student project: use Razorpay TEST keys only (rzp_test_...).")
        self.key_id = key_id
        self.secret = key_secret
        self.webhook_secret = webhook_secret

    def _post(self, path, data):
        login = base64.b64encode(f"{self.key_id}:{self.secret}".encode()).decode()
        request = urllib.request.Request(
            "https://api.razorpay.com/v1" + path,
            data=json.dumps(data).encode(),
            headers={"Authorization": f"Basic {login}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=15) as response:
                return json.load(response)["id"]
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as error:
            raise GatewayError(str(error)) from error

    def create_order(self, amount_paise, receipt):
        return self._post("/orders", {"amount": amount_paise, "currency": "INR", "receipt": receipt})

    def refund(self, payment_id, amount_paise):
        self._post(f"/payments/{payment_id}/refund", {"amount": amount_paise})

    def is_genuine_webhook(self, raw_body, signature):
        if not self.webhook_secret:
            return False
        return hmac.compare_digest(sign(self.webhook_secret, raw_body).encode(), signature.encode())


class DemoGateway(Gateway):
    """No money moves. It plays Razorpay's part so the rest of the code stays the same."""

    name = "demo"
    key_id = None

    def __init__(self, server_secret):
        self.secret = hashlib.sha256(b"dayend-demo-payments:" + server_secret.encode()).hexdigest()

    def create_order(self, _amount_paise, _receipt):
        return f"demo_order_{uuid4().hex}"

    def refund(self, _payment_id, _amount_paise):
        """Nothing to send back, because no money moved."""

    def pay(self, gateway_order):
        payment_id = f"demo_pay_{uuid4().hex}"
        return {"payment_id": payment_id, "signature": sign(self.secret, f"{gateway_order}|{payment_id}")}


def choose_gateway(env):
    if env.get("RAZORPAY_KEY_ID"):
        return RazorpayGateway(env["RAZORPAY_KEY_ID"], env["RAZORPAY_KEY_SECRET"],
                               env.get("RAZORPAY_WEBHOOK_SECRET", ""))
    return DemoGateway(env["DATABASE_URL"])
