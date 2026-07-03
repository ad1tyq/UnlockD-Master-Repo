import { Router } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import pdfParse from 'pdf-parse';
import { pool } from '../db';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const CATEGORY_MAP: [string[], string][] = [
  [['swiggy', 'zomato', 'restaurant', 'cafe', 'food', 'dining'], 'Food & Dining'],
  [['uber', 'ola', 'rapido', 'metro', 'fuel', 'petrol', 'diesel'], 'Transport'],
  [['amazon', 'flipkart', 'myntra', 'ajio', 'shopping'], 'Shopping'],
  [['netflix', 'spotify', 'hotstar', 'prime video', 'youtube'], 'Entertainment'],
  [['rent', 'landlord'], 'Rent'],
  [['electricity', 'water bill', 'gas bill', 'broadband', 'wifi', 'recharge', 'jio', 'airtel'], 'Utilities'],
  [['pharmacy', 'hospital', 'clinic', 'medical', 'doctor'], 'Healthcare'],
  [['school', 'college', 'tuition', 'course', 'udemy', 'coursera'], 'Education'],
  [['salary', 'payroll'], 'Income'],
];

function categorizeMerchant(text: string): string {
  const m = (text || '').toLowerCase();
  for (const [keywords, category] of CATEGORY_MAP) {
    if (keywords.some((k) => m.includes(k))) return category;
  }
  return 'Uncategorized';
}

function parseDateFlexible(str: string): string | null {
  if (!str) return null;
  const s = str.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) {
    const day = m[1].padStart(2, '0');
    const month = m[2].padStart(2, '0');
    return `${m[3]}-${month}-${day}`;
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

function findCol(row: Record<string, any>, candidates: string[]): string | null {
  const keys = Object.keys(row);
  for (const c of candidates) {
    const found = keys.find((k) => k.toLowerCase().includes(c));
    if (found) return found;
  }
  return null;
}

async function detectRecurring() {
  const all = await pool.query('SELECT * FROM imported_transactions ORDER BY merchant, transaction_date');
  const groups = new Map<string, any[]>();
  for (const row of all.rows) {
    const key = (row.merchant || 'unknown').trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }

  const recurringIds: number[] = [];
  for (const [, rows] of groups) {
    if (rows.length < 2) continue;
    const amounts = rows.map((r) => Number(r.amount));
    const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    if (avg <= 0) continue;
    const withinRange = amounts.every((a) => Math.abs(a - avg) / avg <= 0.15);
    if (withinRange) rows.forEach((r) => recurringIds.push(r.id));
  }

  if (recurringIds.length > 0) {
    await pool.query('UPDATE imported_transactions SET is_recurring = TRUE WHERE id = ANY($1)', [recurringIds]);
    await pool.query('UPDATE imported_transactions SET is_recurring = FALSE WHERE id != ALL($1)', [recurringIds]);
  } else {
    await pool.query('UPDATE imported_transactions SET is_recurring = FALSE');
  }

  return recurringIds;
}

// ---------- List imports ----------
router.get('/', async (_req, res) => {
  const result = await pool.query(
    'SELECT * FROM imported_transactions ORDER BY transaction_date DESC NULLS LAST, created_at DESC'
  );
  res.json(result.rows);
});

// ---------- CSV import ----------
router.post('/csv', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

  let records: Record<string, any>[];
  try {
    records = parse(req.file.buffer.toString('utf-8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (err: any) {
    return res.status(400).json({ error: 'Could not parse CSV: ' + err.message });
  }

  const inserted = [];
  for (const row of records) {
    const dateCol = findCol(row, ['date']);
    const amountCol = findCol(row, ['amount', 'debit', 'credit', 'value']);
    const merchantCol = findCol(row, ['merchant', 'description', 'narration', 'details', 'payee']);
    if (!amountCol) continue;

    const rawAmount = String(row[amountCol] ?? '').replace(/[^0-9.\-]/g, '');
    const amountNum = parseFloat(rawAmount);
    if (isNaN(amountNum) || amountNum === 0) continue;

    const paise = Math.round(Math.abs(amountNum) * 100);
    const merchant = merchantCol ? String(row[merchantCol] ?? '').trim() : null;
    const dateVal = dateCol ? parseDateFlexible(String(row[dateCol] ?? '')) : null;
    const category = categorizeMerchant(merchant || '');

    const result = await pool.query(
      `INSERT INTO imported_transactions (source_file, source_type, merchant, description, amount, transaction_date, category)
       VALUES ($1, 'csv', $2, $3, $4, $5, $6) RETURNING *`,
      [req.file.originalname, merchant, merchant, paise, dateVal, category]
    );
    inserted.push(result.rows[0]);
  }

  res.status(201).json({ imported: inserted.length, transactions: inserted });
});

// ---------- PDF import ----------
router.post('/pdf', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

  let text: string;
  try {
    const data = await pdfParse(req.file.buffer);
    text = data.text;
  } catch (err: any) {
    return res.status(400).json({ error: 'Could not parse PDF: ' + err.message });
  }

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const lineRegex = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2})\s+(.+?)\s+([\d,]+\.\d{2})\s*$/;

  const inserted = [];
  for (const line of lines) {
    const match = line.match(lineRegex);
    if (!match) continue;
    const [, dateStr, desc, amountStr] = match;
    const amountNum = parseFloat(amountStr.replace(/,/g, ''));
    if (isNaN(amountNum) || amountNum === 0) continue;

    const paise = Math.round(amountNum * 100);
    const dateVal = parseDateFlexible(dateStr);
    const merchant = desc.trim();
    const category = categorizeMerchant(merchant);

    const result = await pool.query(
      `INSERT INTO imported_transactions (source_file, source_type, merchant, description, amount, transaction_date, category)
       VALUES ($1, 'pdf', $2, $3, $4, $5, $6) RETURNING *`,
      [req.file.originalname, merchant, merchant, paise, dateVal, category]
    );
    inserted.push(result.rows[0]);
  }

  res.status(201).json({ imported: inserted.length, transactions: inserted });
});

// ---------- Update category ----------
router.patch('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { category } = req.body;
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
  if (!category || typeof category !== 'string') return res.status(400).json({ error: 'category is required.' });

  const result = await pool.query(
    'UPDATE imported_transactions SET category = $1 WHERE id = $2 RETURNING *',
    [category.trim(), id]
  );
  if (result.rows.length === 0) return res.status(404).json({ error: 'Not found.' });
  res.json(result.rows[0]);
});

// ---------- Detect recurring ----------
router.post('/detect-recurring', async (_req, res) => {
  const ids = await detectRecurring();
  const result = await pool.query('SELECT * FROM imported_transactions WHERE is_recurring = TRUE ORDER BY merchant');
  res.json({ recurringCount: ids.length, recurring: result.rows });
});

// ---------- Delete an import row ----------
router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id.' });
  await pool.query('DELETE FROM imported_transactions WHERE id = $1', [id]);
  res.status(204).send();
});

export default router;
