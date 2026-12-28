"""Login checks. Needs TEST_DATABASE_URL (a throwaway database ending in _test)."""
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
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())


class FakeKeys:
    def get_signing_key_from_jwt(self, _token):
        return type("Key", (), {"key": KEY.public_key()})


@pytest.fixture
def setup(monkeypatch):
    with psycopg.connect(URL, autocommit=True) as conn:
        assert conn.info.dbname.endswith("_test"), "Refusing to wipe a non-test database"
        conn.execute("drop schema if exists auth cascade; drop schema public cascade; create schema public")
        conn.execute((ROOT / "database/tests/supabase_stub.sql").read_text())
        conn.execute((ROOT / "database/001_schema.sql").read_text())
        user = conn.execute(
            """insert into auth.users (raw_user_meta_data)
               values ('{"full_name": "Asha", "role": "owner"}') returning id""").fetchone()[0]
    monkeypatch.setenv("DATABASE_URL", URL)
    verifier = TokenVerifier(SUPABASE)
    verifier.keys = FakeKeys()
    app = create_app(verifier)
    yield app.test_client(), str(user)
    app.extensions["db"].pool.close()


def token(user, key=KEY, **changes):
    claims = {"sub": user, "aud": "authenticated", "iss": SUPABASE + "/auth/v1",
              "exp": time.time() + 3600, **changes}
    return jwt.encode(claims, key, algorithm="ES256")


def get_me(client, value):
    return client.get("/api/me", headers={"Authorization": f"Bearer {value}"})


def test_health(setup):
    assert setup[0].get("/api/health").json == {"status": "ok"}


def test_valid_login_returns_profile(setup):
    client, user = setup
    assert get_me(client, token(user)).json == {"id": user, "full_name": "Asha", "role": "owner"}


def test_role_inside_token_is_ignored(setup):
    client, user = setup
    fake = token(user, user_metadata={"role": "admin"}, role="admin")
    assert get_me(client, fake).json["role"] == "owner"


def test_no_token(setup):
    assert setup[0].get("/api/me").status_code == 401


@pytest.mark.parametrize("changes", [
    {"key": OTHER_KEY},
    {"exp": time.time() - 60},
    {"aud": "anon"},
    {"iss": "https://evil.example/auth/v1"},
])
def test_bad_tokens_are_rejected(setup, changes):
    client, user = setup
    assert get_me(client, token(user, **changes)).status_code == 401


def test_unsigned_token_is_rejected(setup):
    client, user = setup
    unsigned = jwt.encode({"sub": user, "aud": "authenticated", "iss": SUPABASE + "/auth/v1",
                           "exp": time.time() + 3600}, None, algorithm="none")
    assert get_me(client, unsigned).status_code == 401


def test_nonsense_token(setup):
    assert get_me(setup[0], "hello").status_code == 401


def test_missing_profile(setup):
    assert get_me(setup[0], token("00000000-0000-0000-0000-000000000000")).status_code == 404
