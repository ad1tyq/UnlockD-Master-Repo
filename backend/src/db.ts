import { Pool } from 'pg';

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS accounts (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      balance BIGINT NOT NULL DEFAULT 0
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      from_account_id INT REFERENCES accounts(id),
      to_account_id INT REFERENCES accounts(id),
      amount BIGINT NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL DEFAULT 'completed',
      idempotency_key TEXT UNIQUE,
      category TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS budgets (
      id SERIAL PRIMARY KEY,
      category TEXT NOT NULL,
      month TEXT NOT NULL,
      limit_amount BIGINT NOT NULL CHECK (limit_amount > 0),
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(category, month)
    );
  `);

  const colCheck = await pool.query(`
    SELECT data_type FROM information_schema.columns
    WHERE table_name = 'accounts' AND column_name = 'balance'
  `);
  if (colCheck.rows[0] && colCheck.rows[0].data_type !== 'bigint') {
    await pool.query(`ALTER TABLE accounts ALTER COLUMN balance TYPE BIGINT USING ROUND(balance * 100)::BIGINT`).catch(() => {});
    await pool.query(`ALTER TABLE transactions ALTER COLUMN amount TYPE BIGINT USING ROUND(amount * 100)::BIGINT`).catch(() => {});
    await pool.query(`ALTER TABLE budgets ALTER COLUMN limit_amount TYPE BIGINT USING ROUND(limit_amount * 100)::BIGINT`).catch(() => {});
  }

  await pool.query(`ALTER TABLE transactions ADD COLUMN IF NOT EXISTS category TEXT;`);

  const result = await pool.query('SELECT COUNT(*) FROM accounts');
  if (parseInt(result.rows[0].count) === 0) {
    await pool.query(
      "INSERT INTO accounts (name, balance) VALUES ('Checking', 100000), ('Savings', 50000)"
    );
  }
}
