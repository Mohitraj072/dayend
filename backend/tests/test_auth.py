"""Login checks."""
import time

import jwt
import pytest
from conftest import SUPABASE, make_token
from cryptography.hazmat.primitives.asymmetric import ec

OTHER_KEY = ec.generate_private_key(ec.SECP256R1())


@pytest.fixture
def user(new_user):
    return new_user("owner")


def get_me(client, value):
    return client.get("/api/me", headers={"Authorization": f"Bearer {value}"})


def test_health(client):
    assert client.get("/api/health").json == {"status": "ok"}


def test_valid_login_returns_profile(client, user):
    assert get_me(client, make_token(user)).json == {"id": user, "full_name": "Asha", "role": "owner",
                                                     "is_demo": False}


def test_role_inside_token_is_ignored(client, user):
    fake = make_token(user, user_metadata={"role": "admin"}, role="admin")
    assert get_me(client, fake).json["role"] == "owner"


def test_no_token(client):
    assert client.get("/api/me").status_code == 401


@pytest.mark.parametrize("changes", [
    {"key": OTHER_KEY},
    {"exp": time.time() - 60},
    {"aud": "anon"},
    {"iss": "https://evil.example/auth/v1"},
])
def test_bad_tokens_are_rejected(client, user, changes):
    assert get_me(client, make_token(user, **changes)).status_code == 401


def test_unsigned_token_is_rejected(client, user):
    unsigned = jwt.encode({"sub": user, "aud": "authenticated", "iss": SUPABASE + "/auth/v1",
                           "exp": time.time() + 3600}, None, algorithm="none")
    assert get_me(client, unsigned).status_code == 401


def test_nonsense_token(client):
    assert get_me(client, "hello").status_code == 401


def test_missing_profile(client):
    assert get_me(client, make_token("00000000-0000-0000-0000-000000000000")).status_code == 404
