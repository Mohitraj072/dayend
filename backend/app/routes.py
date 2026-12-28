"""The addresses the frontend can call."""
from flask import Blueprint, abort, current_app, g, jsonify

from .auth import login_required

api = Blueprint("api", __name__)


@api.get("/health")
def health():
    current_app.extensions["db"].one("select 1 as ok")
    return jsonify(status="ok")


@api.get("/me")
@login_required
def me():
    """The logged-in person's profile. The role always comes from our database."""
    profile = current_app.extensions["db"].one(
        "select id, full_name, role from profiles where id = %s", [g.user_id]
    )
    if profile is None:
        abort(404, "We could not find a profile for this account.")
    return jsonify(profile)
