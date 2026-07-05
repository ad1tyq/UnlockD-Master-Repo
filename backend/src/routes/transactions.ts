import { Router } from 'express';
import { pool } from '../db';

const router = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isValidUuid(v: any): v is string {
  return typeof v === 'string' && UUID_REGEX.test(v);
}

function normalizeCategory(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeText(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 500) : null;
}

function buildFilters(query: any) {
  const { search, category, accountId, fromDate, toDate, minAmount, maxAmount } = query;
  const conditions: string[] = [];
  const params: any[] = [];
  let idx = 1;

  if (search && typeof search === 'string' && search.trim()) {
    conditions.push(`(description ILIKE $${idx} OR merchant ILIKE $${idx})`);
    params.push(`%${search.trim()}%`);
    idx++;
  }
  if (category && typeof category === 'string' && category.trim()) {
    conditions.push(`category = $${idx}`);
    params.push(normalizeCategory(category));
    idx++;
  }
  if (accountId && isValidUuid(accountId)) {
    conditions.push(`(from_account_id = $${idx} OR to_account_id = $${idx})`);
    params.push(accountId);
    idx++;
  }
  if (fromDate && typeof fromDate === 'string') {
    conditions.push(`created_at >= $${idx}`);
    params.push(new Date(fromDate));
    idx++;
  }
  if (toDate && typeof toDate === 'string') {
    conditions.push(`created_at <= $${idx}`);
    params.push(new Date(toDate + 'T23:59:59'));
    idx++;
  }
  if (minAmount && !isNaN(Number(minAmount))) {
    conditions.push(`amount >= $${idx}`);
    params.push(Number(minAmount));
    idx++;
  }
  if (maxAmount && !isNaN(Number(maxAmount))) {
    conditions.push(`amount <= $${idx}`);
    params.push(Number(maxAmount));
    idx++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereClause, params };
}

router.get('/', async (req, res) => {
  const { whereClause, params } = buildFilters(req.query);
  const result = await pool.query(`SELECT * FROM transactions ${whereClause} ORDER BY created_at DESC`, params);
  res.json(result.rows);
});

router.get('/export', async (req, res) => {
  const { whereClause, params } = buildFilters(req.query);
  const result = await pool.query(`SELECT * FROM transactions ${whereClause} ORDER BY created_at DESC`, params);

  const escapeCsv = (val: any) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = ['ID', 'From Account', 'To Account', 'Amount (INR)', 'Category', 'Description', 'Merchant', 'Status', 'Date'];
  const rows = result.rows.map((t) => [
    t.id, t.from_account_id, t.to_account_id,
    (Number(t.amount) / 100).toFixed(2),
    t.category || '', t.description || '', t.merchant || '', t.status,
    new Date(t.created_at).toISOString(),
  ]);

  const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="transactions_export.csv"`);
  res.status(200).send(csv);
});

router.post('/', async (req, res) => {
  const { fromAccountId, toAccountId, amount, idempotencyKey, category, description, merchant } = req.body;
  const ownerToken = req.header('x-owner-token');

  if (!ownerToken || typeof ownerToken !== 'string') {
    return res.status(401).json({ error: 'Missing owner token. Cannot verify account ownership.' });
  }
  if (!isValidUuid(fromAccountId) || !isValidUuid(toAccountId)) {
    return res.status(400).json({ error: 'Account IDs must be valid account identifiers.' });
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Amount must be a positive integer number of paise.' });
  }
  if (!idempotencyKey || typeof idempotencyKey !== 'string') {
    return res.status(400).json({ error: 'A valid idempotency key is required.' });
  }
  if (fromAccountId === toAccountId) {
    return res.status(400).json({ error: 'Cannot transfer to the same account.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const senderResult = await client.query(
      'SELECT id, balance, owner_token FROM accounts WHERE id = $1 FOR UPDATE',
      [fromAccountId]
    );
    if (senderResult.rows.length === 0) {
      throw { status: 404, message: 'Sender account not found.' };
    }

    if (senderResult.rows[0].owner_token !== ownerToken) {
      throw { status: 403, message: 'You do not have permission to transfer from this account.' };
    }

    const senderBalance = BigInt(senderResult.rows[0].balance);
    const transferAmount = BigInt(amount);
    if (senderBalance < transferAmount) {
      throw { status: 400, message: 'Insufficient funds for this transfer.' };
    }

    const recipientCheck = await client.query('SELECT id FROM accounts WHERE id = $1', [toAccountId]);
    if (recipientCheck.rows.length === 0) {
      throw { status: 404, message: 'Recipient account not found.' };
    }

    await client.query('UPDATE accounts SET balance = balance - $1 WHERE id = $2', [amount, fromAccountId]);
    await client.query('UPDATE accounts SET balance = balance + $1 WHERE id = $2', [amount, toAccountId]);

    const txResult = await client.query(
      `INSERT INTO transactions (from_account_id, to_account_id, amount, status, idempotency_key, category, description, merchant)
       VALUES ($1, $2, $3, 'completed', $4, $5, $6, $7) RETURNING *`,
      [
        fromAccountId, toAccountId, amount, idempotencyKey,
        normalizeCategory(category), sanitizeText(description), sanitizeText(merchant),
      ]
    );

    await client.query('COMMIT');
    res.status(201).json(txResult.rows[0]);
  } catch (err: any) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ error: 'This transfer was already submitted (duplicate detected).' });
    }
    res.status(err.status || 500).json({ error: err.message || 'Transfer failed unexpectedly.' });
  } finally {
    client.release();
  }
});

router.patch('/:id', async (req, res) => {
  const txnId = Number(req.params.id);
  const { category, description, merchant } = req.body;
  if (!Number.isInteger(txnId)) return res.status(400).json({ error: 'Invalid transaction id.' });

  const existing = await pool.query('SELECT * FROM transactions WHERE id = $1', [txnId]);
  if (existing.rows.length === 0) return res.status(404).json({ error: 'Transaction not found.' });

  const result = await pool.query(
    `UPDATE transactions SET category = $1, description = $2, merchant = $3 WHERE id = $4 RETURNING *`,
    [
      category !== undefined ? normalizeCategory(category) : existing.rows[0].category,
      description !== undefined ? sanitizeText(description) : existing.rows[0].description,
      merchant !== undefined ? sanitizeText(merchant) : existing.rows[0].merchant,
      txnId,
    ]
  );
  res.json(result.rows[0]);
});

export default router;
