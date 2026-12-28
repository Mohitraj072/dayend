"""Shared test setup. Needs TEST_DATABASE_URL (a throwaway database ending in _test)."""
import json
import os
import sys
import time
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
        yield conn


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", URL)
    monkeypatch.setenv("SUPABASE_URL", SUPABASE)
    verifier = TokenVerifier(SUPABASE)
    verifier.keys = FakeKeys()
    app = create_app(verifier)
    yield app.test_client()
    app.extensions["db"].pool.close()


@pytest.fixture
def new_user(db):
    def create(role="customer", name="Asha"):
        row = db.execute("insert into auth.users (raw_user_meta_data) values (%s) returning id",
                         [json.dumps({"full_name": name, "role": role})]).fetchone()
        return str(row[0])
    return create


@pytest.fixture
def call(client):
    """call(user, 'PUT', '/shop', {...}) sends a request as that user."""
    def send(user, method, path, data=None):
        return client.open("/api" + path, method=method, json=data,
                           headers={"Authorization": f"Bearer {make_token(user)}"})
    return send
