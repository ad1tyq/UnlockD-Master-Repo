import { Pool } from 'pg';

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export const DEMO_OWNER_TOKEN = 'sailors-demo-owner';

export async function initDb() {
  await pool.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);

  const accountsExists = await pool.query(`
    SELECT 1 FROM information_schema.tables WHERE table_name = 'accounts'
  `);
  if (accountsExists.rows.length > 0) {
    const idColCheck = await pool.query(`
      SELECT data_type FROM information_schema.columns
      WHERE table_name = 'accounts' AND column_name = 'id'
    `);
    if (idColCheck.rows[0] && idColCheck.rows[0].data_type !== 'uuid') {
      await pool.query('DROP TABLE IF EXISTS transactions CASCADE');
      await pool.query('DROP TABLE IF EXISTS accounts CASCADE');
    }
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS accounts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      balance BIGINT NOT NULL DEFAULT 0,
      owner_token TEXT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_accounts_owner ON accounts(owner_token);`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      from_account_id UUID REFERENCES accounts(id),
      to_account_id UUID REFERENCES accounts(id),
      amount BIGINT NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL DEFAULT 'completed',
      idempotency_key TEXT UNIQUE,
      category TEXT,
      description TEXT,
      merchant TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category);`);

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
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_imports_merchant ON imported_transactions(merchant);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_imports_date ON imported_transactions(transaction_date);`);

  const result = await pool.query('SELECT COUNT(*) FROM accounts');
  if (parseInt(result.rows[0].count) === 0) {
    await pool.query(
      'INSERT INTO accounts (name, balance, owner_token) VALUES ($1, $2, $3), ($4, $5, $6)',
      ['Checking', 100000, DEMO_OWNER_TOKEN, 'Savings', 50000, DEMO_OWNER_TOKEN]
    );
  }
}
