import { Pool } from 'pg';

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS accounts (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      balance NUMERIC(12,2) NOT NULL DEFAULT 0
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      from_account_id INT REFERENCES accounts(id),
      to_account_id INT REFERENCES accounts(id),
      amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL DEFAULT 'completed',
      idempotency_key TEXT UNIQUE,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  const result = await pool.query('SELECT COUNT(*) FROM accounts');
  if (parseInt(result.rows[0].count) === 0) {
    await pool.query(
      "INSERT INTO accounts (name, balance) VALUES ('Checking', 1000), ('Savings', 500)"
    );
  }
}
