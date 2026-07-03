import { useEffect, useMemo, useState } from 'react';

const API = 'http://localhost:3000/api';

interface Account { id: number; name: string; balance: string; }
interface Transaction {
  id: number; from_account_id: number; to_account_id: number;
  amount: string; status: string; category: string | null; created_at: string;
}
interface Budget {
  id: number; category: string; month: string;
  limit: string; spent: string; remaining: string;
  percentUsed: number; status: 'ok' | 'warning' | 'exceeded';
}

function formatPaise(paise: string | number) {
  const rupees = Number(BigInt(paise)) / 100;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(rupees);
}

function rupeesToPaise(rupeeStr: string): number | null {
  const n = Number(rupeeStr);
  if (isNaN(n) || n <= 0) return null;
  const paise = Math.round(n * 100);
  return Number.isInteger(paise) ? paise : null;
}

function isToday(dateStr: string) {
  const d = new Date(dateStr);
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

function currentMonthLabel() {
  return new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function App() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [form, setForm] = useState({ fromAccountId: '', toAccountId: '', amount: '', category: '' });
  const [budgetForm, setBudgetForm] = useState({ category: '', limit: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingBudget, setSavingBudget] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const loadData = async () => {
    try {
      const [a, t, b] = await Promise.all([
        fetch(`${API}/accounts`).then(r => r.json()),
        fetch(`${API}/transactions`).then(r => r.json()),
        fetch(`${API}/budgets`).then(r => r.json()),
      ]);
      setAccounts(a);
      setTransactions(t);
      setBudgets(b);
    } catch {
      setError('Could not reach the backend. Is it running?');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const sameAccountWarning = form.fromAccountId && form.toAccountId && form.fromAccountId === form.toAccountId;
  const paiseAmount = useMemo(() => rupeesToPaise(form.amount), [form.amount]);
  const fromAccount = accounts.find(a => String(a.id) === form.fromAccountId);
  const toAccount = accounts.find(a => String(a.id) === form.toAccountId);

  const openConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (sameAccountWarning) { setError('Cannot transfer to the same account.'); return; }
    if (!paiseAmount) { setError('Enter a valid amount greater than ₹0.'); return; }
    if (!fromAccount) { setError('From account not found.'); return; }
    setShowConfirm(true);
  };

  const confirmTransfer = async () => {
    setSubmitting(true);
    setError(''); setSuccess('');
    try {
      const res = await fetch(`${API}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromAccountId: Number(form.fromAccountId),
          toAccountId: Number(form.toAccountId),
          amount: paiseAmount,
          category: form.category || null,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Transfer failed. Please try again.');
        setShowConfirm(false);
        return;
      }
      setSuccess(`Transfer #${data.id} completed — ${formatPaise(data.amount)} sent successfully.`);
      setForm({ fromAccountId: '', toAccountId: '', amount: '', category: '' });
      setIdempotencyKey(crypto.randomUUID());
      setShowConfirm(false);
      await loadData();
    } catch {
      setError('Could not reach the backend. Check your connection and try again.');
      setShowConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBudgetSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const paiseLimit = rupeesToPaise(budgetForm.limit);
    if (!budgetForm.category.trim()) { setError('Enter a category name for the budget.'); return; }
    if (!paiseLimit) { setError('Enter a valid budget limit greater than ₹0.'); return; }
    setSavingBudget(true);
    try {
      const res = await fetch(`${API}/budgets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: budgetForm.category.trim(), limit: paiseLimit }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not save budget.'); return; }
      setBudgetForm({ category: '', limit: '' });
      await loadData();
    } catch {
      setError('Could not reach the backend.');
    } finally {
      setSavingBudget(false);
    }
  };

  const todaysTx = transactions.filter(t => isToday(t.created_at));
  const successfulTx = transactions.filter(t => t.status === 'completed');
  const totalLiquidity = accounts.reduce((sum, a) => sum + Number(BigInt(a.balance)), 0);
  const alertBudgets = budgets.filter(b => b.status === 'warning' || b.status === 'exceeded');

  const statusColor = (status: string) =>
    status === 'exceeded' ? '#f87171' : status === 'warning' ? '#fbbf24' : '#4ade80';
  const statusBg = (status: string) =>
    status === 'exceeded' ? 'rgba(248,113,113,0.15)' : status === 'warning' ? 'rgba(251,191,36,0.15)' : 'rgba(74,222,128,0.15)';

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
        .modalOverlay { animation: fadeIn 0.15s ease; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      `}</style>

      <div style={s.container}>
        <header style={s.header}>
          <div style={s.logo}>
            <div style={s.logoIcon}>₹</div>
            <span style={s.brand}>Ledger</span>
          </div>
          <span style={s.badge}>Round 1 · Transactions + Budgeting</span>
        </header>

        {error && <div style={s.alertError}>⚠ {error}</div>}
        {success && <div style={s.alertSuccess}>✓ {success}</div>}

        {alertBudgets.length > 0 && (
          <div style={s.notifyBanner}>
            <span style={{ fontWeight: 700 }}>Budget alerts:</span>{' '}
            {alertBudgets.map((b, i) => (
              <span key={b.id}>
                {b.category} is {b.status === 'exceeded' ? 'over its limit' : `at ${b.percentUsed.toFixed(0)}% of its limit`}
                {i < alertBudgets.length - 1 ? ', ' : ''}
              </span>
            ))}
          </div>
        )}

        {loading ? (
          <div style={s.loading}>Loading your accounts…</div>
        ) : (
          <>
            <section style={s.statsGrid}>
              <div style={s.statCard}>
                <div style={s.statLabel}>Today's Transfers</div>
                <div style={s.statValue}>{todaysTx.length}</div>
              </div>
              <div style={s.statCard}>
                <div style={s.statLabel}>Transactions Today</div>
                <div style={s.statValue}>{formatPaise(todaysTx.reduce((sum, t) => sum + Number(BigInt(t.amount)), 0))}</div>
              </div>
              <div style={s.statCard}>
                <div style={s.statLabel}>Successful Transfers</div>
                <div style={s.statValue}>{successfulTx.length}</div>
              </div>
              <div style={s.statCard}>
                <div style={s.statLabel}>Active Accounts</div>
                <div style={s.statValue}>{accounts.length}</div>
              </div>
            </section>

            <section style={s.liquidityCard}>
              <div style={s.liquidityTop}>
                <span style={s.sectionTitleSmall}>Liquidity Overview</span>
                <span style={s.liquidityTotal}>{formatPaise(totalLiquidity)}</span>
              </div>
              <div style={s.liquidityBar}>
                {accounts.map((a, i) => {
                  const pct = totalLiquidity > 0 ? (Number(BigInt(a.balance)) / totalLiquidity) * 100 : 0;
                  return (
                    <div key={a.id} style={{
                      width: `${pct}%`,
                      background: i === 0 ? 'linear-gradient(90deg,#8b5cf6,#6d28d9)' : 'linear-gradient(90deg,#4c1d95,#2e1065)',
                      height: '100%',
                    }} title={`${a.name}: ${formatPaise(a.balance)}`} />
                  );
                })}
              </div>
              <div style={s.liquidityLegend}>
                {accounts.map((a, i) => (
                  <span key={a.id} style={s.legendItem}>
                    <span style={{ ...s.legendDot, background: i === 0 ? '#8b5cf6' : '#4c1d95' }} />
                    {a.name} — {formatPaise(a.balance)}
                  </span>
                ))}
              </div>
            </section>

            <section style={s.accountsGrid}>
              {accounts.length === 0 && <div style={s.emptyText}>No accounts found.</div>}
              {accounts.map((a, i) => (
                <div key={a.id} style={{ ...s.accountCard, background: i === 0 ? s.gradientA : s.gradientB }}>
                  <div style={s.accountTop}>
                    <span style={s.accountLabel}>Account #{a.id}</span>
                    <span style={s.accountDot} />
                  </div>
                  <div style={s.accountName}>{a.name}</div>
                  <div style={s.accountBalance}>{formatPaise(a.balance)}</div>
                </div>
              ))}
            </section>

            <section style={s.card}>
              <h2 style={s.sectionTitle}>New Transfer</h2>
              <form onSubmit={openConfirm} style={s.form}>
                <div style={s.field}>
                  <label style={s.label}>From Account</label>
                  <input style={s.input} placeholder="Account ID" value={form.fromAccountId}
                    onChange={e => setForm({ ...form, fromAccountId: e.target.value })} required />
                </div>
                <div style={s.field}>
                  <label style={s.label}>To Account</label>
                  <input style={s.input} placeholder="Account ID" value={form.toAccountId}
                    onChange={e => setForm({ ...form, toAccountId: e.target.value })} required />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Amount</label>
                  <input style={s.input} placeholder="₹ 0.00" value={form.amount}
                    onChange={e => setForm({ ...form, amount: e.target.value })} required />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Category (optional)</label>
                  <input style={s.input} placeholder="e.g. Groceries" value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value })} />
                </div>
                <button type="submit" style={s.button}>Review Transfer</button>
              </form>
              {sameAccountWarning && (
                <div style={s.inlineWarning}>⚠ Cannot transfer to the same account.</div>
              )}
            </section>

            <section style={s.card}>
              <div style={s.budgetHeaderRow}>
                <h2 style={{ ...s.sectionTitle, marginBottom: 4 }}>Smart Budgeting</h2>
                <span style={s.monthLabel}>{currentMonthLabel()}</span>
              </div>
              <p style={s.subtext}>Budgets auto-carry forward each month. Set a category limit once — spend tracking resets automatically at the start of each new month.</p>

              <form onSubmit={handleBudgetSave} style={{ ...s.form, marginBottom: 24 }}>
                <div style={s.field}>
                  <label style={s.label}>Category</label>
                  <input style={s.input} placeholder="e.g. Groceries" value={budgetForm.category}
                    onChange={e => setBudgetForm({ ...budgetForm, category: e.target.value })} required />
                </div>
                <div style={s.field}>
                  <label style={s.label}>Monthly Limit</label>
                  <input style={s.input} placeholder="₹ 0.00" value={budgetForm.limit}
                    onChange={e => setBudgetForm({ ...budgetForm, limit: e.target.value })} required />
                </div>
                <button type="submit" disabled={savingBudget} style={s.buttonSecondaryAccent}>
                  {savingBudget ? 'Saving…' : 'Set Budget'}
                </button>
              </form>

              {budgets.length === 0 ? (
                <div style={s.emptyText}>No budgets set yet — add one above.</div>
              ) : (
                <div style={s.budgetGrid}>
                  {budgets.map(b => (
                    <div key={b.id} style={s.budgetCard}>
                      <div style={s.budgetTop}>
                        <span style={s.budgetCategory}>{b.category}</span>
                        <span style={{ ...s.statusPill, color: statusColor(b.status), background: statusBg(b.status) }}>
                          {b.status === 'exceeded' ? 'Over limit' : b.status === 'warning' ? 'Approaching limit' : 'On track'}
                        </span>
                      </div>
                      <div style={s.budgetAmounts}>
                        <span style={s.budgetSpent}>{formatPaise(b.spent)}</span>
                        <span style={s.budgetOfLimit}> of {formatPaise(b.limit)}</span>
                      </div>
                      <div style={s.progressTrack}>
                        <div style={{
                          ...s.progressFill,
                          width: `${Math.min(b.percentUsed, 100)}%`,
                          background: statusColor(b.status),
                        }} />
                      </div>
                      <div style={s.budgetFooter}>
                        <span>{b.percentUsed.toFixed(1)}% used</span>
                        <span>
                          {Number(BigInt(b.remaining)) >= 0
                            ? `${formatPaise(b.remaining)} remaining`
                            : `${formatPaise((-Number(BigInt(b.remaining))).toString())} over`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
                          <div style={s.rowFlow}>
                            <span style={s.txnIdBadge}>TXN #{t.id}</span>
                            #{t.from_account_id} → #{t.to_account_id}
                            {t.category && <span style={s.categoryTag}>{t.category}</span>}
                          </div>
                          <div style={s.rowDate}>
                            {new Date(t.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                          </div>
                        </div>
                      </div>
                      <div style={s.rowRight}>
                        <div style={s.rowAmount}>{formatPaise(t.amount)}</div>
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

      {showConfirm && fromAccount && (
        <div className="modalOverlay" style={s.modalOverlay} onClick={() => !submitting && setShowConfirm(false)}>
          <div style={s.modal} onClick={e => e.stopPropagation()}>
            <h3 style={s.modalTitle}>Confirm Transfer</h3>
            <div style={s.modalRow}>
              <span style={s.modalLabel}>From</span>
              <span style={s.modalValue}>{fromAccount.name} (#{fromAccount.id})</span>
            </div>
            <div style={s.modalRow}>
              <span style={s.modalLabel}>To</span>
              <span style={s.modalValue}>{toAccount ? `${toAccount.name} (#${toAccount.id})` : `Account #${form.toAccountId}`}</span>
            </div>
            <div style={s.modalRow}>
              <span style={s.modalLabel}>Amount</span>
              <span style={s.modalValue}>{paiseAmount ? formatPaise(paiseAmount) : '—'}</span>
            </div>
            {form.category && (
              <div style={s.modalRow}>
                <span style={s.modalLabel}>Category</span>
                <span style={s.modalValue}>{form.category}</span>
              </div>
            )}
            <div style={s.modalDivider} />
            <div style={s.modalRow}>
              <span style={s.modalLabel}>Balance before</span>
              <span style={s.modalValue}>{formatPaise(fromAccount.balance)}</span>
            </div>
            <div style={s.modalRow}>
              <span style={s.modalLabel}>Balance after</span>
              <span style={{ ...s.modalValue, color: '#4ade80', fontWeight: 700 }}>
                {paiseAmount ? formatPaise((Number(BigInt(fromAccount.balance)) - paiseAmount)) : '—'}
              </span>
            </div>
            <div style={s.modalActions}>
              <button style={s.buttonSecondary} onClick={() => setShowConfirm(false)} disabled={submitting}>Cancel</button>
              <button style={s.button} onClick={confirmTransfer} disabled={submitting}>
                {submitting ? 'Processing…' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#0a0a0f', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", color: '#f2f2f5', padding: '56px 20px' },
  container: { maxWidth: 780, margin: '0 auto' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  logo: { display: 'flex', alignItems: 'center', gap: 10 },
  logoIcon: { width: 34, height: 34, borderRadius: 10, background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 16 },
  brand: { fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' },
  badge: { fontSize: 12, color: '#a1a1aa', border: '1px solid rgba(255,255,255,0.1)', padding: '5px 12px', borderRadius: 999 },
  alertError: { background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14 },
  alertSuccess: { background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', color: '#86efac', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14 },
  notifyBanner: { background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)', color: '#fde68a', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 13 },
  loading: { textAlign: 'center', padding: '80px 0', color: '#71717a' },
  statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 20 },
  statCard: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: '16px 18px' },
  statLabel: { fontSize: 11, color: '#a1a1aa', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' },
  statValue: { fontSize: 20, fontWeight: 800 },
  liquidityCard: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: 20, marginBottom: 28 },
  liquidityTop: { display: 'flex', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitleSmall: { fontSize: 13, fontWeight: 700, color: '#d4d4d8' },
  liquidityTotal: { fontSize: 13, fontWeight: 700, color: '#a78bfa' },
  liquidityBar: { display: 'flex', width: '100%', height: 10, borderRadius: 999, overflow: 'hidden', background: 'rgba(255,255,255,0.06)', marginBottom: 12 },
  liquidityLegend: { display: 'flex', gap: 16, flexWrap: 'wrap' },
  legendItem: { fontSize: 12, color: '#a1a1aa', display: 'flex', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: '50%' },
  accountsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 16, marginBottom: 36 },
  gradientA: 'linear-gradient(135deg,#312e81 0%,#1e1b4b 100%)',
  gradientB: 'linear-gradient(135deg,#4c1d95 0%,#2e1065 100%)',
  accountCard: { borderRadius: 20, padding: 24, position: 'relative', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' },
  accountTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  accountLabel: { fontSize: 12, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.06em' },
  accountDot: { width: 8, height: 8, borderRadius: '50%', background: '#4ade80' },
  accountName: { fontSize: 15, fontWeight: 600, marginBottom: 10, opacity: 0.9 },
  accountBalance: { fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' },
  card: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 20, padding: 28, marginBottom: 36 },
  sectionTitle: { fontSize: 16, fontWeight: 700, marginTop: 0, marginBottom: 20 },
  subtext: { fontSize: 13, color: '#a1a1aa', marginTop: 0, marginBottom: 20 },
  budgetHeaderRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' },
  monthLabel: { fontSize: 12, color: '#8b5cf6', fontWeight: 600 },
  form: { display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' },
  field: { display: 'flex', flexDirection: 'column', gap: 7, flex: '1 1 150px' },
  label: { fontSize: 12, color: '#a1a1aa', fontWeight: 500 },
  input: { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, padding: '12px 14px', color: '#f5f5f7', fontSize: 14, outline: 'none', transition: 'all 0.15s ease' },
  button: { background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)', color: '#fff', border: 'none', borderRadius: 12, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', height: 46, transition: 'all 0.15s ease', boxShadow: '0 4px 14px rgba(109,40,217,0.35)' },
  buttonSecondary: { background: 'rgba(255,255,255,0.06)', color: '#e4e4e7', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', height: 46 },
  buttonSecondaryAccent: { background: 'rgba(139,92,246,0.15)', color: '#c4b5fd', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 12, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', height: 46 },
  inlineWarning: { marginTop: 12, fontSize: 13, color: '#fca5a5' },
  emptyText: { color: '#71717a', fontSize: 14, padding: '16px 0' },
  budgetGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 14 },
  budgetCard: { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: 18 },
  budgetTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  budgetCategory: { fontSize: 14, fontWeight: 700 },
  statusPill: { fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: '0.03em' },
  budgetAmounts: { marginBottom: 10 },
  budgetSpent: { fontSize: 18, fontWeight: 800 },
  budgetOfLimit: { fontSize: 13, color: '#a1a1aa' },
  progressTrack: { width: '100%', height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginBottom: 10 },
  progressFill: { height: '100%', borderRadius: 999, transition: 'width 0.3s ease' },
  budgetFooter: { display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#71717a' },
  categoryTag: { marginLeft: 10, fontSize: 11, color: '#a78bfa', background: 'rgba(139,92,246,0.12)', padding: '2px 8px', borderRadius: 6 },
  txnIdBadge: { fontSize: 11, color: '#71717a', background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 6, marginRight: 10 },
  list: { display: 'flex', flexDirection: 'column', gap: 8 },
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 14, padding: '14px 18px', transition: 'background 0.15s ease' },
  rowLeft: { display: 'flex', alignItems: 'center', gap: 14 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, background: 'rgba(139,92,246,0.15)', color: '#a78bfa', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 },
  rowFlow: { fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', flexWrap: 'wrap' },
  rowDate: { fontSize: 12, color: '#71717a', marginTop: 4 },
  rowRight: { textAlign: 'right' },
  rowAmount: { fontSize: 15, fontWeight: 700 },
  statusBadge: { display: 'inline-block', marginTop: 4, background: 'rgba(34,197,94,0.15)', color: '#4ade80', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 6, textTransform: 'capitalize' },
  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 20 },
  modal: { background: '#16161d', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 20, padding: 28, width: '100%', maxWidth: 400 },
  modalTitle: { fontSize: 17, fontWeight: 700, marginTop: 0, marginBottom: 20 },
  modalRow: { display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '8px 0' },
  modalLabel: { color: '#a1a1aa' },
  modalValue: { fontWeight: 600 },
  modalDivider: { height: 1, background: 'rgba(255,255,255,0.08)', margin: '12px 0' },
  modalActions: { display: 'flex', gap: 10, marginTop: 24 },
};

export default App;
