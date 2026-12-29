"""Shared test setup. Needs TEST_DATABASE_URL (a throwaway database ending in _test)."""
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
import psycopg
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

ROOT = Path(__file__).parents[2]
sys.path.insert(0, str(ROOT / "backend"))
from app import create_app  # noqa: E402
from app.auth import TokenVerifier  # noqa: E402

URL = os.environ["TEST_DATABASE_URL"]
SUPABASE = "https://test.supabase.co"
KEY = ec.generate_private_key(ec.SECP256R1())


class FakeKeys:
    def get_signing_key_from_jwt(self, _token):
        return type("Key", (), {"key": KEY.public_key()})


def make_token(user, key=KEY, **changes):
    claims = {"sub": user, "aud": "authenticated", "iss": SUPABASE + "/auth/v1",
              "exp": time.time() + 3600, **changes}
    return jwt.encode(claims, key, algorithm="ES256")


@pytest.fixture
def db():
    with psycopg.connect(URL, autocommit=True) as conn:
        assert conn.info.dbname.endswith("_test"), "Refusing to wipe a non-test database"
        conn.execute("drop schema if exists auth cascade; drop schema public cascade; create schema public")
        conn.execute((ROOT / "database/tests/supabase_stub.sql").read_text())
        for file in sorted((ROOT / "database").glob("0*.sql")):
            conn.execute(file.read_text())
        conn.execute("update sample_items set is_active = false")  # test_demo.py turns them on
        yield conn


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", URL)
    monkeypatch.setenv("SUPABASE_URL", SUPABASE)
    monkeypatch.delenv("RAZORPAY_KEY_ID", raising=False)
    verifier = TokenVerifier(SUPABASE)
    verifier.keys = FakeKeys()
    app = create_app(verifier)
    yield app.test_client()
    app.extensions["db"].pool.close()


@pytest.fixture
def new_user(db):
    def create(role="customer", name="Asha", demo=False):
        row = db.execute("insert into auth.users (raw_user_meta_data, is_anonymous) values (%s, %s) returning id",
                         [json.dumps({"full_name": name, "role": role}), demo]).fetchone()
        return str(row[0])
    return create


@pytest.fixture
def call(client):
    """call(user, 'PUT', '/shop', {...}) sends a request as that user."""
    def send(user, method, path, data=None):
        return client.open("/api" + path, method=method, json=data,
                           headers={"Authorization": f"Bearer {make_token(user)}"})
    return send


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


@pytest.fixture
def deal(db, baker, call):
    db.execute("update shops set status = 'approved'")
    return add(call, baker)["id"]


@pytest.fixture
def buyer(new_user):
    return new_user(name="Ravi Kumar")


def reserve(call, who, deal, quantity=1):
    return call(who, "POST", "/orders", {"listing_id": deal, "quantity": quantity})
