import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDb, pool } from './db';
import transactionsRouter from './routes/transactions';
import budgetsRouter from './routes/budgets';
import groupsRouter from './routes/groups';
import importsRouter from './routes/imports';
import analyticsRouter from './routes/analytics';
import insightsRouter from './routes/insights';

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/api/accounts', async (_req, res) => {
  try {
    const result = await pool.query('SELECT * FROM accounts ORDER BY name');
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/accounts/mine', async (req, res) => {
  const token = req.headers['x-owner-token'];
  if (typeof token !== 'string' || !token) {
    return res.status(401).json({ error: 'Missing owner token.' });
  }
  try {
    const result = await pool.query(
      'SELECT * FROM accounts WHERE owner_token = $1 ORDER BY name',
      [token]
    );
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.use('/api/transactions', transactionsRouter);
app.use('/api/budgets', budgetsRouter);
app.use('/api/groups', groupsRouter);
app.use('/api/imports', importsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/insights', insightsRouter);

app.use((req, res) => {
  res.status(404).json({ error: `No route matches ${req.method} ${req.path}` });
});
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

const PORT = process.env.PORT || 3000;
initDb()
  .then(() => {
    app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to init DB:', err);
    process.exit(1);
  });
