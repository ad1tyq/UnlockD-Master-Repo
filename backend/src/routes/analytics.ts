import { Router } from 'express';
import { pool } from '../db';

const router = Router();

router.get('/summary', async (_req, res) => {
  const byCategory = await pool.query(`
    SELECT COALESCE(category, 'uncategorized') as category, SUM(amount) as total, COUNT(*) as count
    FROM imported_transactions GROUP BY category ORDER BY total DESC
  `);

  const byMonth = await pool.query(`
    SELECT to_char(transaction_date, 'YYYY-MM') as month, SUM(amount) as total
    FROM imported_transactions
    WHERE transaction_date IS NOT NULL
    GROUP BY month ORDER BY month ASC
  `);

  const topMerchants = await pool.query(`
    SELECT merchant, SUM(amount) as total, COUNT(*) as count
    FROM imported_transactions
    WHERE merchant IS NOT NULL AND merchant != ''
    GROUP BY merchant ORDER BY total DESC LIMIT 10
  `);

  const recurring = await pool.query(
    'SELECT * FROM imported_transactions WHERE is_recurring = TRUE ORDER BY merchant'
  );

  res.json({
    byCategory: byCategory.rows,
    byMonth: byMonth.rows,
    topMerchants: topMerchants.rows,
    recurring: recurring.rows,
  });
});

export default router;
