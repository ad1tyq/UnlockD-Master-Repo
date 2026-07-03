import { Router } from 'express';
import { pool } from '../db';

const router = Router();

// ---------- Create group ----------
// POST /api/groups  { name, members: string[] }
router.post('/', async (req, res) => {
  const { name, members } = req.body;

  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Group name is required.' });
  }
  if (!Array.isArray(members) || members.length < 2) {
    return res.status(400).json({ error: 'At least 2 members are required to split bills.' });
  }
  if (members.some((m: any) => typeof m !== 'string' || !m.trim())) {
    return res.status(400).json({ error: 'All member names must be non-empty strings.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const groupResult = await client.query(
      'INSERT INTO groups (name) VALUES ($1) RETURNING *',
      [name.trim()]
    );
    const group = groupResult.rows[0];

    const memberRows = [];
    for (const m of members) {
      const r = await client.query(
        'INSERT INTO group_members (group_id, name) VALUES ($1, $2) RETURNING *',
        [group.id, m.trim()]
      );
      memberRows.push(r.rows[0]);
    }

    await client.query('COMMIT');
    res.status(201).json({ ...group, members: memberRows });
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message || 'Failed to create group.' });
  } finally {
    client.release();
  }
});

// ---------- List groups ----------
router.get('/', async (_req, res) => {
  const groups = await pool.query('SELECT * FROM groups ORDER BY created_at DESC');
  const results = await Promise.all(
    groups.rows.map(async (g) => {
      const members = await pool.query('SELECT * FROM group_members WHERE group_id = $1 ORDER BY id', [g.id]);
      return { ...g, members: members.rows };
    })
  );
  res.json(results);
});

// ---------- Get single group with expenses, balances, settlements ----------
router.get('/:id', async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId)) return res.status(400).json({ error: 'Invalid group id.' });

  const groupResult = await pool.query('SELECT * FROM groups WHERE id = $1', [groupId]);
  if (groupResult.rows.length === 0) return res.status(404).json({ error: 'Group not found.' });

  const members = await pool.query('SELECT * FROM group_members WHERE group_id = $1 ORDER BY id', [groupId]);
  const expenses = await pool.query('SELECT * FROM expenses WHERE group_id = $1 ORDER BY created_at DESC', [groupId]);

  const expensesWithSplits = await Promise.all(
    expenses.rows.map(async (e) => {
      const splits = await pool.query('SELECT * FROM expense_splits WHERE expense_id = $1', [e.id]);
      return { ...e, splits: splits.rows };
    })
  );

  const balances = await computeBalances(groupId);

  const settlements = await pool.query(
    'SELECT * FROM settlements WHERE group_id = $1 ORDER BY created_at DESC',
    [groupId]
  );

  res.json({
    group: groupResult.rows[0],
    members: members.rows,
    expenses: expensesWithSplits,
    balances,
    settlements: settlements.rows,
  });
});

// ---------- Add an expense ----------
// POST /api/groups/:id/expenses
// { description, amount (integer paise), paidBy (member id), splitType: 'equal'|'custom', splits?: [{memberId, amount}] }
router.post('/:id/expenses', async (req, res) => {
  const groupId = Number(req.params.id);
  const { description, amount, paidBy, splitType, splits } = req.body;

  if (!Number.isInteger(groupId)) return res.status(400).json({ error: 'Invalid group id.' });
  if (!description || typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'Description is required.' });
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Amount must be a positive integer number of paise.' });
  }
  if (!Number.isInteger(paidBy)) {
    return res.status(400).json({ error: 'paidBy must be a valid member id.' });
  }
  if (splitType !== 'equal' && splitType !== 'custom') {
    return res.status(400).json({ error: "splitType must be 'equal' or 'custom'." });
  }

  const membersResult = await pool.query('SELECT * FROM group_members WHERE group_id = $1', [groupId]);
  const memberIds = membersResult.rows.map((m) => m.id);
  if (memberIds.length === 0) return res.status(404).json({ error: 'Group not found or has no members.' });
  if (!memberIds.includes(paidBy)) {
    return res.status(400).json({ error: 'paidBy must be a member of this group.' });
  }

  let computedSplits: { memberId: number; amount: number }[] = [];

  if (splitType === 'equal') {
    const n = memberIds.length;
    const base = Math.floor(amount / n);
    const remainder = amount - base * n; // distribute leftover paise, exact, no float drift
    computedSplits = memberIds.map((id, idx) => ({
      memberId: id,
      amount: base + (idx < remainder ? 1 : 0),
    }));
  } else {
    if (!Array.isArray(splits) || splits.length === 0) {
      return res.status(400).json({ error: 'Custom split requires a splits array.' });
    }
    for (const s of splits) {
      if (!Number.isInteger(s.memberId) || !memberIds.includes(s.memberId)) {
        return res.status(400).json({ error: 'Each split must reference a valid member id.' });
      }
      if (!Number.isInteger(s.amount) || s.amount < 0) {
        return res.status(400).json({ error: 'Each split amount must be a non-negative integer (paise).' });
      }
    }
    const total = splits.reduce((sum: number, s: any) => sum + s.amount, 0);
    if (total !== amount) {
      return res.status(400).json({ error: `Custom split amounts (${total}) must sum exactly to the total amount (${amount}).` });
    }
    computedSplits = splits.map((s: any) => ({ memberId: s.memberId, amount: s.amount }));
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const expenseResult = await client.query(
      `INSERT INTO expenses (group_id, description, amount, paid_by, split_type)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [groupId, description.trim(), amount, paidBy, splitType]
    );
    const expense = expenseResult.rows[0];

    for (const sp of computedSplits) {
      await client.query(
        'INSERT INTO expense_splits (expense_id, member_id, amount_owed) VALUES ($1, $2, $3)',
        [expense.id, sp.memberId, sp.amount]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ ...expense, splits: computedSplits });
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message || 'Failed to add expense.' });
  } finally {
    client.release();
  }
});

// ---------- Compute net balances for a group ----------
async function computeBalances(groupId: number) {
  const members = await pool.query('SELECT * FROM group_members WHERE group_id = $1 ORDER BY id', [groupId]);
  const balanceMap = new Map<number, bigint>();
  for (const m of members.rows) balanceMap.set(m.id, 0n);

  const expenses = await pool.query('SELECT * FROM expenses WHERE group_id = $1', [groupId]);
  for (const e of expenses.rows) {
    const paidBy: number = e.paid_by;
    balanceMap.set(paidBy, (balanceMap.get(paidBy) ?? 0n) + BigInt(e.amount));

    const splits = await pool.query('SELECT * FROM expense_splits WHERE expense_id = $1', [e.id]);
    for (const sp of splits.rows) {
      balanceMap.set(sp.member_id, (balanceMap.get(sp.member_id) ?? 0n) - BigInt(sp.amount_owed));
    }
  }

  return members.rows.map((m) => ({
    memberId: m.id,
    name: m.name,
    balance: balanceMap.get(m.id)!.toString(), // positive = is owed money, negative = owes money
  }));
}

// ---------- Generate optimized settlements (minimum transaction greedy netting) ----------
// POST /api/groups/:id/settle
router.post('/:id/settle', async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId)) return res.status(400).json({ error: 'Invalid group id.' });

  const groupCheck = await pool.query('SELECT * FROM groups WHERE id = $1', [groupId]);
  if (groupCheck.rows.length === 0) return res.status(404).json({ error: 'Group not found.' });

  const balances = await computeBalances(groupId);

  // Split into creditors (owed money, balance > 0) and debtors (owe money, balance < 0)
  const creditors = balances
    .filter((b) => BigInt(b.balance) > 0n)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: BigInt(b.balance) }))
    .sort((a, b) => (b.amount > a.amount ? 1 : -1));

  const debtors = balances
    .filter((b) => BigInt(b.balance) < 0n)
    .map((b) => ({ memberId: b.memberId, name: b.name, amount: -BigInt(b.balance) }))
    .sort((a, b) => (b.amount > a.amount ? 1 : -1));

  const transactions: { fromMemberId: number; toMemberId: number; amount: bigint }[] = [];

  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settleAmount = debtor.amount < creditor.amount ? debtor.amount : creditor.amount;

    if (settleAmount > 0n) {
      transactions.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amount: settleAmount,
      });
    }

    debtor.amount -= settleAmount;
    creditor.amount -= settleAmount;

    if (debtor.amount === 0n) i++;
    if (creditor.amount === 0n) j++;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Clear out old pending settlements so we don't accumulate stale/duplicate ones
    await client.query("DELETE FROM settlements WHERE group_id = $1 AND status = 'pending'", [groupId]);

    const created = [];
    for (const t of transactions) {
      const r = await client.query(
        `INSERT INTO settlements (group_id, from_member_id, to_member_id, amount, status)
         VALUES ($1, $2, $3, $4, 'pending') RETURNING *`,
        [groupId, t.fromMemberId, t.toMemberId, t.amount.toString()]
      );
      created.push(r.rows[0]);
    }
    await client.query('COMMIT');
    res.status(201).json(created);
  } catch (err: any) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message || 'Failed to generate settlements.' });
  } finally {
    client.release();
  }
});

// ---------- Mark a settlement paid/pending ----------
// PATCH /api/settlements/:id  { status: 'paid' | 'pending' }
router.patch('/settlements/:id', async (req, res) => {
  const settlementId = Number(req.params.id);
  const { status } = req.body;

  if (!Number.isInteger(settlementId)) return res.status(400).json({ error: 'Invalid settlement id.' });
  if (status !== 'paid' && status !== 'pending') {
    return res.status(400).json({ error: "status must be 'paid' or 'pending'." });
  }

  const settledAt = status === 'paid' ? new Date() : null;
  const result = await pool.query(
    'UPDATE settlements SET status = $1, settled_at = $2 WHERE id = $3 RETURNING *',
    [status, settledAt, settlementId]
  );
  if (result.rows.length === 0) return res.status(404).json({ error: 'Settlement not found.' });
  res.json(result.rows[0]);
});

export default router;
