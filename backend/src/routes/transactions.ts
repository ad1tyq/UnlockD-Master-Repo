import { Router } from 'express';
import { pool } from '../db';

const router = Router();

router.get('/', async (_req, res) => {
  const result = await pool.query('SELECT * FROM transactions ORDER BY created_at DESC');
  res.json(result.rows);
});

router.post('/', async (req, res) => {
  const { fromAccountId, toAccountId, amount, idempotencyKey } = req.body;

  if (!fromAccountId || !toAccountId || !amount || amount <= 0) {
    return res.status(400).json({ error: 'Invalid transfer payload' });
  }
  if (fromAccountId === toAccountId) {
    return res.status(400).json({ error: 'Cannot transfer to the same account' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const senderResult = await client.query(
      'SELECT balance FROM accounts WHERE id = $1 FOR UPDATE',
      [fromAccountId]
    );
    if (senderResult.rows.length === 0) {
      throw { status: 404, message: 'Sender account not found' };
    }
    const senderBalance = parseFloat(senderResult.rows[0].balance);
    if (senderBalance < amount) {
      throw { status: 400, message: 'Insufficient funds' };
    }

    await client.query('UPDATE accounts SET balance = balance - $1 WHERE id = $2', [amount, fromAccountId]);
    await client.query('UPDATE accounts SET balance = balance + $1 WHERE id = $2', [amount, toAccountId]);

    const txResult = await client.query(
      `INSERT INTO transactions (from_account_id, to_account_id, amount, status, idempotency_key)
       VALUES ($1, $2, $3, 'completed', $4) RETURNING *`,
      [fromAccountId, toAccountId, amount, idempotencyKey || null]
    );

    await client.query('COMMIT');
    res.status(201).json(txResult.rows[0]);
  } catch (err: any) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Duplicate transaction' });
    }
    res.status(err.status || 500).json({ error: err.message || 'Transfer failed' });
  } finally {
    client.release();
  }
});

export default router;
