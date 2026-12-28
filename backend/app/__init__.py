"""Creates the DayEnd backend."""
import os

from flask import Flask, jsonify
from flask_cors import CORS
from psycopg_pool import PoolTimeout
from werkzeug.exceptions import HTTPException

from .auth import TokenVerifier
from .db import Database
from .routes import api


def create_app(verifier=None):
    app = Flask(__name__)
    app.extensions["db"] = Database(os.environ["DATABASE_URL"])
    app.extensions["verifier"] = verifier or TokenVerifier(os.environ["SUPABASE_URL"])

    # Only our own website may call this API from a browser.
    origin = os.environ.get("FRONTEND_ORIGIN", "http://localhost:5173")
    CORS(app, resources={r"/api/*": {"origins": [origin]}})

    app.register_blueprint(api, url_prefix="/api")

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.description), error.code

    @app.errorhandler(PoolTimeout)
    def database_down(_error):
        return jsonify(error="The database is not responding. Try again in a minute."), 503

    return app
