"""A small pool of database connections that requests share."""
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


class Database:
    def __init__(self, url):
        self.pool = ConnectionPool(
            url,
            min_size=1,
            max_size=5,
            timeout=10,
            open=False,
            check=ConnectionPool.check_connection,  # replaces dropped connections
            kwargs={"row_factory": dict_row, "connect_timeout": 10},
        )

    def transaction(self):
        """Several steps that succeed or fail together: with db.transaction() as conn: ..."""
        self.pool.open()
        return self.pool.connection()

    def one(self, sql, params=()):
        """Run a query and return the first row as a dictionary, or None."""
        self.pool.open()  # does nothing if already open
        with self.pool.connection() as conn:
            return conn.execute(sql, params).fetchone()

    def all(self, sql, params=()):
        """Run a query and return every row as a list of dictionaries."""
        self.pool.open()
        with self.pool.connection() as conn:
            return conn.execute(sql, params).fetchall()
