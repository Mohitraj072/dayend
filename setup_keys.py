"""Asks for your Supabase details, checks them, and writes the two secret files.

Nothing you type here leaves your computer, except to connect to your own Supabase.
"""
import json
import re
import sys
import urllib.error
import urllib.request
from getpass import getpass
from pathlib import Path
from urllib.parse import quote

import psycopg

ROOT = Path(__file__).parent


def fail(message):
    sys.exit(f"\nSTOPPED: {message}\nNothing was saved. Run setup.bat again when ready.")


def database_url(text, password):
    """Put the password into the Session pooler address from Supabase."""
    match = re.match(r"postgres(?:ql)?://([^:@/]+)(?::.*)?@([^@/]+?)(?::(\d+))?/(\w+)", text)
    if not match:
        raise ValueError("That does not look like a connection string. It starts with postgresql://")
    user, host, port, name = match.groups()
    if not host.endswith(".pooler.supabase.com") or port == "6543":
        raise ValueError("Please copy the 'Session pooler' string (port 5432), not Direct or Transaction.")
    return f"postgresql://{user}:{quote(password, safe='')}@{host}:5432/{name}"


def main():
    print("\n=== DayEnd: connect to Supabase ===\n")
    text = input("1. Session pooler connection string: ").strip()
    ref = re.match(r"postgres(?:ql)?://postgres\.([a-z0-9]+)[:@]", text)
    if not ref:
        fail("Copy the 'Session pooler' string. It starts with postgresql://postgres.")
    url = f"https://{ref.group(1)}.supabase.co"

    key = input("2. Publishable key (sb_publishable_...): ").strip()
    if not key.startswith("sb_publishable_"):
        fail("Use the PUBLISHABLE key. Never use the secret key here.")

    password = getpass("3. Database password (stays hidden while you paste, then Enter): ").strip()
    try:
        db_url = database_url(text, password)
    except ValueError as error:
        fail(error)

    print("\nChecking the login service...")
    request = urllib.request.Request(url + "/auth/v1/settings", headers={"apikey": key})
    try:
        settings = json.load(urllib.request.urlopen(request, timeout=15))
        keys = json.load(urllib.request.urlopen(url + "/auth/v1/.well-known/jwks.json", timeout=15))
    except (urllib.error.URLError, TimeoutError) as error:
        fail(f"Could not reach Supabase login with that key ({error}).")

    print("Checking the database...")
    try:
        with psycopg.connect(db_url, connect_timeout=15) as conn:
            tables = conn.execute(
                "select count(*) from pg_tables where schemaname = 'public' and tablename in "
                "('profiles', 'shops', 'listings', 'orders', 'payments')").fetchone()[0]
    except psycopg.OperationalError as error:
        reason = "The database password is wrong." if "password" in str(error).lower() else str(error)
        fail(reason)
    if tables != 5:
        fail(f"Found {tables} of the 5 DayEnd tables. Run 001_schema.sql in Supabase first.")

    (ROOT / "backend/.env").write_text(
        f"SUPABASE_URL={url}\nDATABASE_URL='{db_url}'\nFRONTEND_ORIGIN=http://localhost:5173\n")
    (ROOT / "frontend/.env.local").write_text(
        f"VITE_SUPABASE_URL={url}\nVITE_SUPABASE_PUBLISHABLE_KEY={key}\n")

    print("\nALL GOOD. Saved backend/.env and frontend/.env.local")
    if not keys.get("keys"):
        print("NOTE: this project has no public signing key yet. Tell Claude: 'JWKS is empty'.")
    if not settings.get("mailer_autoconfirm"):
        print("NOTE: 'Confirm email' is still ON in Supabase. Turn it off while we build.")


if __name__ == "__main__":
    main()
