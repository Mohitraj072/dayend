"""Starts the backend on your computer: python run.py"""
from dotenv import load_dotenv

load_dotenv()

from app import create_app  # noqa: E402  (settings must load first)

app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
