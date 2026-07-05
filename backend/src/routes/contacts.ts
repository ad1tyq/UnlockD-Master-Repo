import { Router } from 'express';
import { pool } from '../db';

const router = Router();

function ownerFrom(req: any): string | null {
  const t = req.headers['x-owner-token'];
  return typeof t === 'string' && t.length > 0 ? t : null;
}

router.get('/', async (req, res) => {
  const owner = ownerFrom(req);
  if (!owner) return res.status(401).json({ error: 'Missing owner token.' });
  try {
    const result = await pool.query(
      'SELECT id, name, phone, upi_id, created_at FROM contacts WHERE owner_token = $1 ORDER BY name ASC',
      [owner]
    );
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  const owner = ownerFrom(req);
  if (!owner) return res.status(401).json({ error: 'Missing owner token.' });
  const { name, phone, upi_id } = req.body;
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Contact name is required.' });
  }
  try {
    const result = await pool.query(
      'INSERT INTO contacts (owner_token, name, phone, upi_id) VALUES ($1, $2, $3, $4) RETURNING id, name, phone, upi_id, created_at',
      [owner, name.trim(), phone || null, upi_id || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  const owner = ownerFrom(req);
  if (!owner) return res.status(401).json({ error: 'Missing owner token.' });
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid contact id.' });
  try {
    const result = await pool.query(
      'DELETE FROM contacts WHERE id = $1 AND owner_token = $2 RETURNING id',
      [id, owner]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Contact not found.' });
    res.json({ deleted: id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
