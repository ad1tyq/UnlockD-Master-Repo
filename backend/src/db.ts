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

  await pool.query(`
    CREATE TABLE IF NOT EXISTS groups (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS group_members (
      id SERIAL PRIMARY KEY,
      group_id INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      name TEXT NOT NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      group_id INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      amount BIGINT NOT NULL CHECK (amount > 0),
      paid_by INT NOT NULL REFERENCES group_members(id),
      split_type TEXT NOT NULL DEFAULT 'equal',
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS expense_splits (
      id SERIAL PRIMARY KEY,
      expense_id INT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
      member_id INT NOT NULL REFERENCES group_members(id),
      amount_owed BIGINT NOT NULL CHECK (amount_owed >= 0)
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS settlements (
      id SERIAL PRIMARY KEY,
      group_id INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      from_member_id INT NOT NULL REFERENCES group_members(id),
      to_member_id INT NOT NULL REFERENCES group_members(id),
      amount BIGINT NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT NOW(),
      settled_at TIMESTAMP
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS imported_transactions (
      id SERIAL PRIMARY KEY,
      source_file TEXT,
      source_type TEXT NOT NULL,
      merchant TEXT,
      description TEXT,
      amount BIGINT NOT NULL,
      transaction_date DATE,
      category TEXT,
      is_recurring BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW()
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
  await pool.query(`ALTER TABLE transactions ADD COLUMN IF NOT EXISTS description TEXT;`);
  await pool.query(`ALTER TABLE transactions ADD COLUMN IF NOT EXISTS merchant TEXT;`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_imports_merchant ON imported_transactions(merchant);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_imports_date ON imported_transactions(transaction_date);`);

  const result = await pool.query('SELECT COUNT(*) FROM accounts');
  if (parseInt(result.rows[0].count) === 0) {
    await pool.query(
      "INSERT INTO accounts (name, balance) VALUES ('Checking', 100000), ('Savings', 50000)"
    );
  }
}
