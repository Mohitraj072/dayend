"""Tests for the database files on an EMPTY, throwaway Postgres database.

WARNING: this wipes the database it uses. Never point it at Supabase.
Set TEST_DATABASE_URL; the database name must end in _test.
"""
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
import pytest

URL = os.environ["TEST_DATABASE_URL"]
HERE = Path(__file__).parent


@pytest.fixture
def db():
    with psycopg.connect(URL, autocommit=True) as conn:
        assert conn.info.dbname.endswith("_test"), "Refusing to wipe a non-test database"
        conn.execute("drop schema if exists auth cascade; drop schema public cascade; create schema public")
        conn.execute((HERE / "supabase_stub.sql").read_text())
        for file in sorted(HERE.parent.glob("0*.sql")):
            conn.execute(file.read_text())
        yield conn


def user(db, role="customer"):
    return db.execute(
        "insert into auth.users (raw_user_meta_data) values (jsonb_build_object('role', %s::text)) returning id",
        [role]).fetchone()[0]


def listing(db, qty=5, shop_status="approved", ended=False):
    owner = user(db, "owner")
    shop = db.execute(
        "insert into shops (owner_id, name, address, status) values (%s, 'Test Bakery', 'Bengaluru', %s) returning id",
        [owner, shop_status]).fetchone()[0]
    end = "-1 hour" if ended else "3 hours"
    item = db.execute(
        """insert into listings (shop_id, title, is_veg, original_price_paise, sale_price_paise,
             quantity_total, quantity_left, pickup_start, pickup_end, best_before)
           values (%s, 'Croissant', true, 50000, 20000, %s, %s, now() - interval '2 hours',
             now() + %s::interval, now() + interval '1 day') returning id""",
        [shop, qty, qty, end]).fetchone()[0]
    return owner, item


def reserve(db, customer, item, qty=1):
    return db.execute("select id, total_paise, status, pickup_code from reserve_listing(%s, %s, %s)",
                      [customer, item, qty]).fetchone()


def left(db, item):
    return db.execute("select quantity_left from listings where id = %s", [item]).fetchone()[0]


def add_payment(db, order_id, amount=20000):
    db.execute("insert into payments (order_id, razorpay_order_id, amount_paise) values (%s, 'rzp_o', %s)",
               [order_id, amount])


def confirm(db, amount=20000):
    return db.execute("select confirm_payment('rzp_o', 'rzp_p', %s)", [amount]).fetchone()[0]


def test_twenty_people_one_item(db):
    _, item = listing(db, qty=1)
    customers = [user(db) for _ in range(20)]

    def attempt(customer):
        with psycopg.connect(URL, autocommit=True) as conn:
            try:
                reserve(conn, customer, item)
                return True
            except psycopg.errors.RaiseException as error:
                assert "NOT_AVAILABLE" in str(error)
                return False

    with ThreadPoolExecutor(20) as pool:
        results = list(pool.map(attempt, customers))
    assert results.count(True) == 1
    assert left(db, item) == 0


def test_total_uses_database_price(db):
    _, item = listing(db)
    assert reserve(db, user(db), item, 3)[1] == 60000
    assert left(db, item) == 2


@pytest.mark.parametrize("kwargs", [{"shop_status": "pending"}, {"ended": True}, {"qty": 1}])
def test_cannot_reserve_unavailable(db, kwargs):
    _, item = listing(db, **kwargs)
    with pytest.raises(psycopg.errors.RaiseException, match="NOT_AVAILABLE"):
        reserve(db, user(db), item, 2)


@pytest.mark.parametrize("qty", [0, -5, 11, None])
def test_bad_quantity(db, qty):
    _, item = listing(db)
    with pytest.raises(psycopg.errors.RaiseException, match="INVALID_QUANTITY"):
        reserve(db, user(db), item, qty)


def test_unpaid_order_expires_and_returns_stock_once(db):
    _, item = listing(db)
    order = reserve(db, user(db), item, 2)
    db.execute("update orders set expires_at = now() - interval '1 minute' where id = %s", [order[0]])
    assert db.execute("select expire_unpaid_orders()").fetchone()[0] == 1
    assert db.execute("select expire_unpaid_orders()").fetchone()[0] == 0
    assert left(db, item) == 5


def test_payment_repeated_is_safe_and_paid_order_never_expires(db):
    _, item = listing(db)
    order = reserve(db, user(db), item)
    add_payment(db, order[0])
    assert confirm(db) == "captured"
    assert confirm(db) == "captured"
    db.execute("update orders set expires_at = now() - interval '1 minute'")
    assert db.execute("select expire_unpaid_orders()").fetchone()[0] == 0


def test_wrong_amount_rejected(db):
    _, item = listing(db)
    order = reserve(db, user(db), item)
    add_payment(db, order[0])
    with pytest.raises(psycopg.errors.RaiseException, match="AMOUNT_MISMATCH"):
        confirm(db, 100)
    assert db.execute("select status from orders").fetchone()[0] == "reserved"


def test_late_payment_is_marked_for_refund(db):
    _, item = listing(db)
    order = reserve(db, user(db), item)
    add_payment(db, order[0])
    db.execute("update orders set expires_at = now() - interval '1 minute'")
    db.execute("select expire_unpaid_orders()")
    assert confirm(db) == "refund_due"
    assert db.execute("select status from orders").fetchone()[0] == "expired"


def test_qr_works_once_for_the_right_owner_after_payment(db):
    owner, item = listing(db)
    order = reserve(db, user(db), item)
    add_payment(db, order[0])

    def scan(who):
        return db.execute("select status from collect_order(%s, %s)", [who, order[3]]).fetchone()[0]

    with pytest.raises(psycopg.errors.RaiseException):
        scan(owner)                       # not paid yet
    confirm(db)
    with pytest.raises(psycopg.errors.RaiseException):
        scan(user(db, "owner"))           # a different bakery
    assert scan(owner) == "collected"
    with pytest.raises(psycopg.errors.RaiseException):
        scan(owner)                       # second scan


def test_nobody_can_sign_up_as_admin(db):
    for asked, given in [("admin", "customer"), ("owner", "owner"), ("customer", "customer")]:
        person = user(db, asked)
        assert db.execute("select role from profiles where id = %s", [person]).fetchone()[0] == given


@pytest.mark.parametrize("role", ["anon", "authenticated"])
def test_browser_has_no_direct_access(db, role):
    db.execute(f"set role {role}")
    for table in ["profiles", "shops", "listings", "orders", "payments", "admin_log", "sample_items",
                  "reviews", "favourites", "shop_ratings"]:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            db.execute(f"select * from {table}")
    for call in ["expire_unpaid_orders()", "confirm_payment('a', 'b', 1)",
                 "reserve_listing(gen_random_uuid(), gen_random_uuid(), 1)",
                 "collect_order(gen_random_uuid(), gen_random_uuid())",
                 "cancel_order(gen_random_uuid(), gen_random_uuid())", "clean_demos()",
                 "refresh_samples()", "make_demo_shop(gen_random_uuid())",
                 "price_at(2, 1, now(), now())",
                 "make_demo_history(gen_random_uuid(), gen_random_uuid())"]:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            db.execute(f"select {call}")


def test_unsafe_food_dates_rejected(db):
    _, item = listing(db)
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("update listings set best_before = pickup_end - interval '1 minute' where id = %s", [item])


def test_photo_upload_only_to_own_folder_and_only_by_owners(db):
    owner, customer = user(db, "owner"), user(db)

    def upload(who, folder):
        db.execute("reset role")
        db.execute("select set_config('test.user_id', %s, false)", [str(who)])
        db.execute("set role authenticated")
        db.execute("insert into storage.objects (bucket_id, name) values ('food-photos', %s)", [f"{folder}/a.jpg"])

    upload(owner, owner)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        upload(owner, customer)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        upload(customer, customer)


def test_one_customer_cannot_beat_the_unpaid_limit(db):
    _, item = listing(db, qty=20)
    customer = user(db)

    def attempt(_):
        with psycopg.connect(URL, autocommit=True) as conn:
            try:
                reserve(conn, customer, item)
                return True
            except psycopg.errors.RaiseException as error:
                assert "TOO_MANY_UNPAID" in str(error)
                return False

    with ThreadPoolExecutor(10) as pool:
        assert list(pool.map(attempt, range(10))).count(True) == 2
    assert left(db, item) == 18


def test_payment_after_cancelling_is_marked_for_refund(db):
    _, item = listing(db)
    customer = user(db)
    order = reserve(db, customer, item)
    add_payment(db, order[0])
    assert db.execute("select cancel_order(%s, %s)", [customer, order[0]]).fetchone()[0] is True
    assert confirm(db) == "refund_due"
    assert left(db, item) == 5
