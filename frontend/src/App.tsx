import { useEffect, useState } from 'react';

const API = 'http://localhost:3000/api';

interface Account {
  id: number;
  name: string;
  balance: string;
}

interface Transaction {
  id: number;
  from_account_id: number;
  to_account_id: number;
  amount: string;
  status: string;
  created_at: string;
}

function formatINR(amount: string | number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

function App() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [form, setForm] = useState({ fromAccountId: '', toAccountId: '', amount: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const [a, t] = await Promise.all([
        fetch(`${API}/accounts`).then(r => r.json()),
        fetch(`${API}/transactions`).then(r => r.json()),
      ]);
      setAccounts(a);
      setTransactions(t);
    } catch {
      setError('Could not reach the backend. Is it running?');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromAccountId: Number(form.fromAccountId),
          toAccountId: Number(form.toAccountId),
          amount: Number(form.amount),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Transfer failed');
        return;
      }
      setSuccess(`Transferred ${formatINR(form.amount)} successfully.`);
      setForm({ fromAccountId: '', toAccountId: '', amount: '' });
      await loadData();
    } catch {
      setError('Could not reach the backend.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={s.page}>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        input::placeholder { color: #6b6b76; }
        input:focus { border-color: #8b5cf6 !important; box-shadow: 0 0 0 3px rgba(139,92,246,0.15); }
        button:hover:not(:disabled) { filter: brightness(1.1); transform: translateY(-1px); }
        button:active:not(:disabled) { transform: translateY(0); }
        .row:hover { background: rgba(255,255,255,0.05) !important; }
      `}</style>

      <div style={s.container}>
        <header style={s.header}>
          <div style={s.logo}>
            <div style={s.logoIcon}>₹</div>
            <span style={s.brand}>Ledger</span>
          </div>
          <span style={s.badge}>Round 1 · Transactions</span>
        </header>

        {error && <div style={s.alertError}>⚠ {error}</div>}
        {success && <div style={s.alertSuccess}>✓ {success}</div>}

        {loading ? (
          <div style={s.loading}>Loading your accounts…</div>
        ) : (
          <>
            <section style={s.accountsGrid}>
              {accounts.length === 0 && <div style={s.emptyText}>No accounts found.</div>}
              {accounts.map((a, i) => (
                <div key={a.id} style={{ ...s.accountCard, background: i === 0 ? s.gradientA : s.gradientB }}>
                  <div style={s.accountTop}>
                    <span style={s.accountLabel}>Account #{a.id}</span>
                    <span style={s.accountDot} />
                  </div>
                  <div style={s.accountName}>{a.name}</div>
                  <div style={s.accountBalance}>{formatINR(a.balance)}</div>
                </div>
              ))}
            </section>

            <section style={s.card}>
              <h2 style={s.sectionTitle}>New Transfer</h2>
              <form onSubmit={handleTransfer} style={s.form}>
                <div style={s.field}>
                  <label style={s.label}>From Account</label>
                  <input style={s.input} placeholder="Account ID"
                    value={form.fromAccountId}
                    onChange={e => setForm({ ...form, fromAccountId: e.target.value })} required />
                </div>
                <div style={s.field}>
                  <label style={s.label}>To Account</label>
                  <input style={s.input} placeholder="Account ID"
                    value={form.toAccountId}
                    onChange={e => setForm({ ...form, toAccountId: e.target.value })} required />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Amount</label>
                  <input style={s.input} placeholder="₹ 0.00"
                    value={form.amount}
                    onChange={e => setForm({ ...form, amount: e.target.value })} required />
                </div>
                <button type="submit" disabled={submitting} style={s.button}>
                  {submitting ? 'Processing…' : 'Send Transfer'}
                </button>
              </form>
            </section>

            <section>
              <h2 style={s.sectionTitle}>Transaction History</h2>
              {transactions.length === 0 ? (
                <div style={s.emptyText}>No transactions yet.</div>
              ) : (
                <div style={s.list}>
                  {transactions.map(t => (
                    <div key={t.id} className="row" style={s.row}>
                      <div style={s.rowLeft}>
                        <div style={s.rowIcon}>↔</div>
                        <div>
                          <div style={s.rowFlow}>#{t.from_account_id} → #{t.to_account_id}</div>
                          <div style={s.rowDate}>
                            {new Date(t.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                          </div>
                        </div>
                      </div>
                      <div style={s.rowRight}>
                        <div style={s.rowAmount}>{formatINR(t.amount)}</div>
                        <span style={s.statusBadge}>{t.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: '#0a0a0f',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    color: '#f2f2f5',
    padding: '56px 20px',
  },
  container: { maxWidth: 760, margin: '0 auto' },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 40,
  },
  logo: { display: 'flex', alignItems: 'center', gap: 10 },
  logoIcon: {
    width: 34, height: 34, borderRadius: 10, background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 16,
  },
  brand: { fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' },
  badge: {
    fontSize: 12, color: '#a1a1aa', border: '1px solid rgba(255,255,255,0.1)',
    padding: '5px 12px', borderRadius: 999,
  },
  alertError: {
    background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
    color: '#fca5a5', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14,
  },
  alertSuccess: {
    background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)',
    color: '#86efac', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14,
  },
  loading: { textAlign: 'center', padding: '80px 0', color: '#71717a' },
  accountsGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 16, marginBottom: 36,
  },
  gradientA: 'linear-gradient(135deg,#312e81 0%,#1e1b4b 100%)',
  gradientB: 'linear-gradient(135deg,#4c1d95 0%,#2e1065 100%)',
  accountCard: {
    borderRadius: 20, padding: 24, position: 'relative', overflow: 'hidden',
    border: '1px solid rgba(255,255,255,0.08)',
  },
  accountTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  accountLabel: { fontSize: 12, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.06em' },
  accountDot: { width: 8, height: 8, borderRadius: '50%', background: '#4ade80' },
  accountName: { fontSize: 15, fontWeight: 600, marginBottom: 10, opacity: 0.9 },
  accountBalance: { fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' },
  card: {
    background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 20, padding: 28, marginBottom: 36,
  },
  sectionTitle: { fontSize: 16, fontWeight: 700, marginTop: 0, marginBottom: 20 },
  form: { display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' },
  field: { display: 'flex', flexDirection: 'column', gap: 7, flex: '1 1 150px' },
  label: { fontSize: 12, color: '#a1a1aa', fontWeight: 500 },
  input: {
    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 12, padding: '12px 14px', color: '#f5f5f7', fontSize: 14, outline: 'none',
    transition: 'all 0.15s ease',
  },
  button: {
    background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)', color: '#fff', border: 'none',
    borderRadius: 12, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer',
    height: 46, transition: 'all 0.15s ease', boxShadow: '0 4px 14px rgba(109,40,217,0.35)',
  },
  emptyText: { color: '#71717a', fontSize: 14, padding: '16px 0' },
  list: { display: 'flex', flexDirection: 'column', gap: 8 },
  row: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)',
    borderRadius: 14, padding: '14px 18px', transition: 'background 0.15s ease',
  },
  rowLeft: { display: 'flex', alignItems: 'center', gap: 14 },
  rowIcon: {
    width: 36, height: 36, borderRadius: 10, background: 'rgba(139,92,246,0.15)',
    color: '#a78bfa', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16,
  },
  rowFlow: { fontSize: 14, fontWeight: 600 },
  rowDate: { fontSize: 12, color: '#71717a', marginTop: 2 },
  rowRight: { textAlign: 'right' },
  rowAmount: { fontSize: 15, fontWeight: 700 },
  statusBadge: {
    display: 'inline-block', marginTop: 4, background: 'rgba(34,197,94,0.15)', color: '#4ade80',
    fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 6, textTransform: 'capitalize',
  },
};

export default App;
