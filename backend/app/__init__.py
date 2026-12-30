"""Creates the DayEnd backend."""
import os
from datetime import datetime

from flask import Flask, jsonify
from flask.json.provider import DefaultJSONProvider
from flask_cors import CORS
from psycopg_pool import PoolTimeout
from werkzeug.exceptions import HTTPException

from .admin import admin
from .auth import TokenVerifier
from .customer import customer
from .db import Database
from .gateway import choose_gateway
from .owner import owner
from .payments import payments
from .routes import api
from .sales import sales


class JSONProvider(DefaultJSONProvider):
    """Send dates in the ISO format browsers understand best."""

    @staticmethod
    def default(value):
        if isinstance(value, datetime):
            return value.isoformat()
        return DefaultJSONProvider.default(value)


def create_app(verifier=None):
    app = Flask(__name__)
    app.json = JSONProvider(app)
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # requests are small; photos go to Storage
    app.config["SUPABASE_URL"] = os.environ["SUPABASE_URL"].rstrip("/")
    app.extensions["db"] = Database(os.environ["DATABASE_URL"])
    app.extensions["verifier"] = verifier or TokenVerifier(app.config["SUPABASE_URL"])
    app.extensions["gateway"] = choose_gateway(os.environ)

    # Only our own website may call this API from a browser.
    origin = os.environ.get("FRONTEND_ORIGIN", "http://localhost:5173").rstrip("/")
    CORS(app, resources={r"/api/*": {"origins": [origin]}})

    app.register_blueprint(api, url_prefix="/api")
    app.register_blueprint(customer, url_prefix="/api")
    app.register_blueprint(payments, url_prefix="/api")
    app.register_blueprint(owner, url_prefix="/api/shop")
    app.register_blueprint(sales, url_prefix="/api/shop/sales")
    app.register_blueprint(admin, url_prefix="/api/admin")

    @app.after_request
    def security_headers(response):
        response.headers["Cache-Control"] = "no-store"  # never keep private answers in a cache
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.description), error.code

    @app.errorhandler(PoolTimeout)
    def database_down(_error):
        return jsonify(error="The database is not responding. Try again in a minute."), 503

    return app
