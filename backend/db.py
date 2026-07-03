import os

import psycopg2
from psycopg2.extras import RealDictCursor

DATABASE_URL = os.getenv("DATABASE_URL")


class InsufficientFundsError(Exception):
    pass


def get_connection():
    return psycopg2.connect(DATABASE_URL)


def create_tables():
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                CREATE TABLE IF NOT EXISTS accounts (
                    id SERIAL PRIMARY KEY,
                    owner_name TEXT NOT NULL,
                    balance NUMERIC(12,2) NOT NULL DEFAULT 0,
                    created_at TIMESTAMPTZ DEFAULT now()
                )
            """)
            cur.execute("""
                CREATE TABLE IF NOT EXISTS transactions (
                    id SERIAL PRIMARY KEY,
                    from_account_id INT REFERENCES accounts(id),
                    to_account_id INT REFERENCES accounts(id),
                    amount NUMERIC(12,2) NOT NULL,
                    status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'failed')),
                    idempotency_key TEXT UNIQUE NOT NULL,
                    created_at TIMESTAMPTZ DEFAULT now()
                )
            """)
        conn.commit()
    finally:
        conn.close()


def seed_accounts():
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM accounts")
            (count,) = cur.fetchone()
            if count == 0:
                cur.execute("""
                    INSERT INTO accounts (owner_name, balance) VALUES
                    ('Alice', 1000),
                    ('Bob', 1000),
                    ('Charlie', 1000)
                """)
        conn.commit()
    finally:
        conn.close()


def list_accounts():
    conn = get_connection()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT id, owner_name, balance, created_at FROM accounts ORDER BY id")
            return cur.fetchall()
    finally:
        conn.close()


def list_transactions(account_id=None):
    conn = get_connection()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            if account_id is None:
                cur.execute("SELECT * FROM transactions ORDER BY created_at DESC")
            else:
                cur.execute(
                    """
                    SELECT * FROM transactions
                    WHERE from_account_id = %s OR to_account_id = %s
                    ORDER BY created_at DESC
                    """,
                    (account_id, account_id),
                )
            return cur.fetchall()
    finally:
        conn.close()


def execute_transfer(from_account_id, to_account_id, amount, idempotency_key):
    conn = get_connection()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Idempotency check: if we've already processed this key, hand back
            # the original result instead of transferring money a second time.
            # This must happen before any locking so retries are cheap.
            cur.execute(
                "SELECT * FROM transactions WHERE idempotency_key = %s",
                (idempotency_key,),
            )
            existing = cur.fetchone()
            if existing:
                conn.commit()
                return existing

            # Lock both accounts FOR UPDATE in ascending id order (never in
            # "from, to" order). If two transfers run concurrently in opposite
            # directions (A->B and B->A), locking by id instead of role means
            # both always request the same row first, so neither can hold one
            # lock while waiting on the other -> no deadlock.
            lower_id, higher_id = sorted([from_account_id, to_account_id])
            cur.execute("SELECT id, balance FROM accounts WHERE id = %s FOR UPDATE", (lower_id,))
            lower_row = cur.fetchone()
            cur.execute("SELECT id, balance FROM accounts WHERE id = %s FOR UPDATE", (higher_id,))
            higher_row = cur.fetchone()
            balances_by_id = {lower_row["id"]: lower_row["balance"], higher_row["id"]: higher_row["balance"]}

            if balances_by_id[from_account_id] < amount:
                conn.rollback()
                raise InsufficientFundsError(
                    f"Account {from_account_id} has insufficient funds for a transfer of {amount}"
                )

            cur.execute(
                "UPDATE accounts SET balance = balance - %s WHERE id = %s",
                (amount, from_account_id),
            )
            cur.execute(
                "UPDATE accounts SET balance = balance + %s WHERE id = %s",
                (amount, to_account_id),
            )
            cur.execute(
                """
                INSERT INTO transactions
                    (from_account_id, to_account_id, amount, status, idempotency_key)
                VALUES (%s, %s, %s, 'completed', %s)
                RETURNING *
                """,
                (from_account_id, to_account_id, amount, idempotency_key),
            )
            transaction = cur.fetchone()

        conn.commit()
        return transaction
    except InsufficientFundsError:
        raise
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
