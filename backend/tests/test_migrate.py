"""The database updater, on a database where only 001 was run by hand."""
import sys

from conftest import ROOT

sys.path.insert(0, str(ROOT / "database"))
from migrate import migrate  # noqa: E402


def test_applies_only_missing_files_once(db):
    db.execute("drop schema auth cascade; drop schema public cascade; create schema public")
    db.execute((ROOT / "database/tests/supabase_stub.sql").read_text())
    db.execute((ROOT / "database/001_schema.sql").read_text())
    everything = sorted(file.name for file in (ROOT / "database").glob("0*.sql"))
    assert migrate(db) == everything[1:]
    assert migrate(db) == []
