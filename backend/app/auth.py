"""Checks who is calling the API.

Supabase signs every login token with a private key. We check the signature
with its public key, so nobody can forge a token or edit the user id inside.
"""
from functools import wraps

import jwt
from flask import abort, current_app, g, request


class TokenVerifier:
    def __init__(self, supabase_url):
        self.issuer = supabase_url.rstrip("/") + "/auth/v1"
        self.keys = jwt.PyJWKClient(self.issuer + "/.well-known/jwks.json", timeout=10)

    def user_id(self, token):
        key = self.keys.get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token,
            key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=self.issuer,
            leeway=10,
            options={"require": ["exp", "sub"]},
        )
        return claims["sub"]


def login_required(view):
    """Allow the request only with a valid login token."""

    @wraps(view)
    def wrapper(*args, **kwargs):
        scheme, _, token = request.headers.get("Authorization", "").partition(" ")
        if scheme != "Bearer" or not token:
            abort(401, "Log in to continue.")
        try:
            g.user_id = current_app.extensions["verifier"].user_id(token)
        except jwt.PyJWKClientConnectionError:
            abort(503, "The login service is not responding. Try again in a minute.")
        except jwt.PyJWTError:
            abort(401, "Your login has expired. Log in again.")
        return view(*args, **kwargs)

    return wrapper


def role_required(role):
    """Allow the request only for one kind of user. The role is read from our database."""

    def decorator(view):
        @wraps(view)
        @login_required
        def wrapper(*args, **kwargs):
            profile = current_app.extensions["db"].one(
                "select role from profiles where id = %s", [g.user_id]
            )
            if profile is None or profile["role"] != role:
                abort(403, "Your account cannot do this.")
            return view(*args, **kwargs)

        return wrapper

    return decorator
