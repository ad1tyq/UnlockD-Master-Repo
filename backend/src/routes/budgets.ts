import { Router } from 'express';
import { pool } from '../db';

const router = Router();

function normalizeCategory(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function currentMonthKey(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

router.get('/', async (req, res) => {
  const month = (req.query.month as string) || currentMonthKey();

  const priorBudgets = await pool.query(
    `SELECT DISTINCT ON (category) category, limit_amount
     FROM budgets WHERE month < $1 ORDER BY category, month DESC`,
    [month]
  );
  for (const row of priorBudgets.rows) {
    await pool.query(
      `INSERT INTO budgets (category, month, limit_amount) VALUES ($1, $2, $3)
       ON CONFLICT (category, month) DO NOTHING`,
      [row.category, month, row.limit_amount]
    );
  }

  const budgets = await pool.query('SELECT * FROM budgets WHERE month = $1 ORDER BY category', [month]);

  const results = await Promise.all(
    budgets.rows.map(async (b) => {
      const spendResult = await pool.query(
        `SELECT COALESCE(SUM(amount), 0) as spent FROM transactions
         WHERE category = $1 AND to_char(created_at, 'YYYY-MM') = $2`,
        [b.category, month]
      );
      const spent = BigInt(spendResult.rows[0].spent);
      const limit = BigInt(b.limit_amount);
      const remaining = limit - spent;
      const percentUsed = limit > 0n ? Math.round((Number(spent) / Number(limit)) * 10000) / 100 : 0;

      let status: 'ok' | 'warning' | 'exceeded' = 'ok';
      if (percentUsed >= 100) status = 'exceeded';
      else if (percentUsed >= 80) status = 'warning';

      return {
        id: b.id, category: b.category, month: b.month,
        limit: limit.toString(), spent: spent.toString(), remaining: remaining.toString(),
        percentUsed, status,
      };
    })
  );

  res.json(results);
});

router.post('/', async (req, res) => {
  const { limit, month } = req.body;
  const category = normalizeCategory(req.body.category);
  const targetMonth = month || currentMonthKey();

  if (!category || !Number.isInteger(limit) || limit <= 0) {
    return res.status(400).json({ error: 'category and a positive integer limit (in paise) are required.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO budgets (category, month, limit_amount) VALUES ($1, $2, $3)
       ON CONFLICT (category, month) DO UPDATE SET limit_amount = $3 RETURNING *`,
      [category, targetMonth, limit]
    );
    res.status(201).json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to save budget.' });
  }
});

export default router;
