import { Router } from 'express';
import { pool } from '../db';

const router = Router();

function monthKey(offset: number, base = new Date()) {
  const d = new Date(base.getFullYear(), base.getMonth() + offset, 1);
  return d.toISOString().slice(0, 7);
}
function clamp(n: number, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, n));
}
function titleCase(str: string) {
  return str.replace(/\b\w/g, (c) => c.toUpperCase());
}

router.get('/summary', async (_req, res) => {
  try {
    const categoryRows = await pool.query(`
      SELECT category, amount::text as amount, to_char(created_at, 'YYYY-MM') as month
      FROM transactions WHERE category IS NOT NULL
      UNION ALL
      SELECT category, amount::text as amount, to_char(transaction_date, 'YYYY-MM') as month
      FROM imported_transactions WHERE transaction_date IS NOT NULL
    `);

    // category -> month -> total paise
    const byCategoryMonth = new Map<string, Map<string, number>>();
    for (const row of categoryRows.rows) {
      const cat = (row.category || 'uncategorized').toLowerCase();
      const amt = Number(row.amount);
      if (!byCategoryMonth.has(cat)) byCategoryMonth.set(cat, new Map());
      const m = byCategoryMonth.get(cat)!;
      m.set(row.month, (m.get(row.month) || 0) + amt);
    }

    const thisMonth = monthKey(0);
    const lastMonth = monthKey(-1);
    const months3 = [monthKey(-1), monthKey(-2), monthKey(-3)];
    const catList = Array.from(byCategoryMonth.keys());

    // ---- 1. Savings rate (25%) ----
    const incomeThis = byCategoryMonth.get('income')?.get(thisMonth) || 0;
    let expenseThis = 0;
    for (const cat of catList) {
      if (cat === 'income') continue;
      expenseThis += byCategoryMonth.get(cat)?.get(thisMonth) || 0;
    }
    const savingsRate = incomeThis > 0 ? (incomeThis - expenseThis) / incomeThis : null;
    const savingsScore = savingsRate === null ? 50 : clamp(50 + savingsRate * 150);

    // ---- 2. Budget adherence (25%) ----
    const budgets = await pool.query(
      `SELECT category, limit_amount FROM budgets WHERE month = $1`,
      [thisMonth]
    );
    let budgetScore = 65; // neutral default when no budgets exist yet
    if (budgets.rows.length > 0) {
      const scores = await Promise.all(
        budgets.rows.map(async (b) => {
          const spendRes = await pool.query(
            `SELECT COALESCE(SUM(amount),0) as spent FROM transactions
             WHERE category = $1 AND to_char(created_at,'YYYY-MM') = $2`,
            [b.category, thisMonth]
          );
          const spent = Number(spendRes.rows[0].spent);
          const limit = Number(b.limit_amount);
          const pct = limit > 0 ? (spent / limit) * 100 : 0;
          return pct <= 80 ? 100 : clamp(100 - (pct - 80) * 2);
        })
      );
      budgetScore = scores.reduce((a, b) => a + b, 0) / scores.length;
    }

    // ---- 3. Liquidity buffer (20%) ----
    const accountsRes = await pool.query('SELECT balance FROM accounts');
    const totalBalance = accountsRes.rows.reduce((sum, a) => sum + Number(a.balance), 0);
    let avgMonthlyExpense = 0;
    let monthsWithData = 0;
    for (const m of months3) {
      let total = 0;
      for (const cat of catList) {
        if (cat === 'income') continue;
        total += byCategoryMonth.get(cat)?.get(m) || 0;
      }
      if (total > 0) { avgMonthlyExpense += total; monthsWithData++; }
    }
    avgMonthlyExpense = monthsWithData > 0 ? avgMonthlyExpense / monthsWithData : 0;
    const monthsOfBuffer = avgMonthlyExpense > 0 ? totalBalance / avgMonthlyExpense : null;
    const liquidityScore = monthsOfBuffer === null ? 50 : clamp((monthsOfBuffer / 6) * 100);

    // ---- 4. Spending diversity via Herfindahl-Hirschman Index (15%) ----
    let diversityScore = 50;
    const lastMonthCats = catList.filter(
      (c) => c !== 'income' && (byCategoryMonth.get(c)?.get(lastMonth) || 0) > 0
    );
    if (lastMonthCats.length > 0) {
      const totalLastMonth = lastMonthCats.reduce(
        (sum, c) => sum + (byCategoryMonth.get(c)!.get(lastMonth) || 0), 0
      );
      const hhi = lastMonthCats.reduce((sum, c) => {
        const share = (byCategoryMonth.get(c)!.get(lastMonth) || 0) / totalLastMonth;
        return sum + share * share;
      }, 0);
      diversityScore = clamp((1 - hhi) * 100);
    }

    // ---- 5. Recurring-expense stability (15%) ----
    const recurringRes = await pool.query(
      `SELECT
         COALESCE(SUM(amount) FILTER (WHERE is_recurring = TRUE), 0) as recurring_total,
         COALESCE(SUM(amount), 0) as all_total
       FROM imported_transactions
       WHERE transaction_date >= $1`,
      [new Date(new Date().setMonth(new Date().getMonth() - 3))]
    );
    const recurringTotal = Number(recurringRes.rows[0].recurring_total);
    const allTotal = Number(recurringRes.rows[0].all_total);
    const recurringRatio = allTotal > 0 ? recurringTotal / allTotal : null;
    const recurringScore = recurringRatio === null ? 50 : clamp(100 - Math.abs(recurringRatio - 0.5) * 200);

    const weights = { savings: 0.25, budget: 0.25, liquidity: 0.2, diversity: 0.15, recurring: 0.15 };
    const overall = Math.round(
      savingsScore * weights.savings +
      budgetScore * weights.budget +
      liquidityScore * weights.liquidity +
      diversityScore * weights.diversity +
      recurringScore * weights.recurring
    );
    const grade = overall >= 80 ? 'Excellent' : overall >= 60 ? 'Good' : overall >= 40 ? 'Fair' : 'Needs Attention';

    // ---- Insight feed: month-over-month trends ----
    const insights: { type: string; severity: 'info' | 'warning' | 'positive'; message: string }[] = [];
    for (const cat of catList) {
      if (cat === 'income') continue;
      const curr = byCategoryMonth.get(cat)?.get(thisMonth) || 0;
      const prev = byCategoryMonth.get(cat)?.get(lastMonth) || 0;
      if (prev > 0 && curr > 0) {
        const pctChange = ((curr - prev) / prev) * 100;
        if (Math.abs(pctChange) >= 20) {
          insights.push({
            type: 'trend',
            severity: pctChange > 0 ? 'warning' : 'positive',
            message: `${titleCase(cat)} spending is ${pctChange > 0 ? 'up' : 'down'} ${Math.abs(pctChange).toFixed(0)}% this month vs last (₹${(curr / 100).toFixed(0)} vs ₹${(prev / 100).toFixed(0)}).`,
          });
        }
      }
    }

    // ---- Anomaly detection ----
    const txnAvgRes = await pool.query(`
      SELECT category, AVG(amount) as avg_amount FROM transactions
      WHERE category IS NOT NULL GROUP BY category
    `);
    const categoryAvg = new Map<string, number>();
    for (const r of txnAvgRes.rows) categoryAvg.set(r.category.toLowerCase(), Number(r.avg_amount));

    const thisMonthTxns = await pool.query(
      `SELECT id, category, amount, description, merchant, created_at FROM transactions
       WHERE category IS NOT NULL AND to_char(created_at,'YYYY-MM') = $1`,
      [thisMonth]
    );
    const anomalies: any[] = [];
    for (const t of thisMonthTxns.rows) {
      const cat = t.category.toLowerCase();
      const avg = categoryAvg.get(cat) || 0;
      const amt = Number(t.amount);
      if (avg > 0 && amt > avg * 2.5) {
        anomalies.push({
          id: t.id, category: t.category, amount: t.amount,
          description: t.description, merchant: t.merchant, created_at: t.created_at,
          message: `Unusually large ${titleCase(cat)} transaction: ₹${(amt / 100).toFixed(0)} (${(amt / avg).toFixed(1)}x your typical ${titleCase(cat)} spend).`,
        });
      }
    }

    // ---- Forecast: weighted moving average per category ----
    const forecast: { category: string; predicted: number }[] = [];
    for (const cat of catList) {
      if (cat === 'income') continue;
      const vals = months3.map((m) => byCategoryMonth.get(cat)?.get(m) || 0).filter((v) => v > 0);
      if (vals.length === 0) continue;
      const weightsArr = vals.length === 3 ? [0.5, 0.3, 0.2] : vals.length === 2 ? [0.6, 0.4] : [1];
      const predicted = vals.reduce((sum, v, i) => sum + v * weightsArr[i], 0);
      forecast.push({ category: titleCase(cat), predicted: Math.round(predicted) });
    }
    forecast.sort((a, b) => b.predicted - a.predicted);

    if (insights.length === 0 && anomalies.length === 0) {
      insights.push({ type: 'tip', severity: 'info', message: 'No major spending shifts detected this month — your spending pattern is stable.' });
    }

    res.json({
      healthScore: {
        overall, grade,
        breakdown: {
          savings: Math.round(savingsScore),
          budgetAdherence: Math.round(budgetScore),
          liquidity: Math.round(liquidityScore),
          diversity: Math.round(diversityScore),
          recurringStability: Math.round(recurringScore),
        },
      },
      insights,
      anomalies,
      forecast: forecast.slice(0, 6),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute insights.' });
  }
});

export default router;
