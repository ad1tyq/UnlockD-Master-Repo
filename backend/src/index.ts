import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDb, pool } from './db';
import transactionsRouter from './routes/transactions';
import budgetsRouter from './routes/budgets';
import groupsRouter from './routes/groups';
import importsRouter from './routes/imports';
import analyticsRouter from './routes/analytics';

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/api/accounts', async (_req, res) => {
  const result = await pool.query('SELECT * FROM accounts');
  res.json(result.rows);
});

app.use('/api/transactions', transactionsRouter);
app.use('/api/budgets', budgetsRouter);
app.use('/api/groups', groupsRouter);
app.use('/api/imports', importsRouter);
app.use('/api/analytics', analyticsRouter);

const PORT = process.env.PORT || 3000;
initDb()
  .then(() => {
    app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to init DB:', err);
    process.exit(1);
  });
