"""Applies new database files (002, 003, ...) to your Supabase project, once each.

Run by update.bat. It remembers what it has done in the table schema_migrations.
"""
import os
import re
import sys
from pathlib import Path

import psycopg
from dotenv import load_dotenv

HERE = Path(__file__).parent


def migrate(conn):
    """Apply each missing file. A file is saved completely or not at all."""
    with conn.transaction():
        conn.execute("""
            create table if not exists public.schema_migrations (
              name text primary key, applied_at timestamptz not null default now());
            alter table public.schema_migrations enable row level security;
            revoke all on public.schema_migrations from anon, authenticated;""")
        # 001 was run by hand in the Supabase SQL Editor.
        conn.execute("""
            insert into public.schema_migrations (name)
            select '001_schema.sql' where to_regclass('public.profiles') is not null
            on conflict do nothing""")
    done = {row[0] for row in conn.execute("select name from public.schema_migrations")}
    applied = []
    for file in sorted(HERE.glob("0*.sql")):
        if file.name in done:
            continue
        # This script opens the transaction, so drop the file's own begin/commit.
        sql = re.sub(r"(?m)^(begin|commit);\s*$", "", file.read_text(encoding="utf-8"))
        with conn.transaction():
            conn.execute(sql)
            conn.execute("insert into public.schema_migrations (name) values (%s)", [file.name])
        applied.append(file.name)
    return applied


if __name__ == "__main__":
    load_dotenv(HERE.parent / "backend/.env")
    try:
        with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True, connect_timeout=15) as connection:
            names = migrate(connection)
    except (KeyError, psycopg.Error) as error:
        sys.exit(f"DATABASE NOT UPDATED: {error!r}")
    print("Database updated: " + ", ".join(names) if names else "Database is already up to date.")
