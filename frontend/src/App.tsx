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
interface GroupMember { id: number; group_id: number; name: string; }
interface Group { id: number; name: string; created_at: string; members: GroupMember[]; }
interface ExpenseSplit { id?: number; expense_id?: number; memberId?: number; member_id?: number; amount_owed?: number; amount?: number; }
interface Expense {
  id: number; group_id: number; description: string; amount: string;
  paid_by: number; split_type: string; created_at: string; splits: ExpenseSplit[];
}
interface Balance { memberId: number; name: string; balance: string; }
interface Settlement {
  id: number; group_id: number; from_member_id: number; to_member_id: number;
  amount: string; status: 'pending' | 'paid'; created_at: string; settled_at: string | null;
}
interface GroupDetail {
  group: Group; members: GroupMember[]; expenses: Expense[]; balances: Balance[]; settlements: Settlement[];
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

  // ---- Bill splitting state ----
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [groupDetail, setGroupDetail] = useState<GroupDetail | null>(null);
  const [groupForm, setGroupForm] = useState({ name: '', membersText: '' });
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    description: '', amount: '', paidBy: '', splitType: 'equal' as 'equal' | 'custom',
    customSplits: {} as Record<number, string>,
  });
  const [addingExpense, setAddingExpense] = useState(false);
  const [settling, setSettling] = useState(false);

  const loadData = async () => {
    try {
      const [a, t, b, g] = await Promise.all([
        fetch(`${API}/accounts`).then(r => r.json()),
        fetch(`${API}/transactions`).then(r => r.json()),
        fetch(`${API}/budgets`).then(r => r.json()),
        fetch(`${API}/groups`).then(r => r.json()),
      ]);
      setAccounts(a);
      setTransactions(t);
      setBudgets(b);
      setGroups(g);
    } catch {
      setError('Could not reach the backend. Is it running?');
    } finally {
      setLoading(false);
    }
  };

  const loadGroupDetail = async (groupId: number) => {
    try {
      const res = await fetch(`${API}/groups/${groupId}`);
      const data = await res.json();
      if (res.ok) setGroupDetail(data);
    } catch {
      setError('Could not load group details.');
    }
  };

  useEffect(() => { loadData(); }, []);
  useEffect(() => {
    if (selectedGroupId !== null) loadGroupDetail(selectedGroupId);
    else setGroupDetail(null);
  }, [selectedGroupId]);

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
      if (!res.ok) { setError(data.error || 'Transfer failed. Please try again.'); setShowConfirm(false); return; }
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

  // ---- Bill splitting handlers ----
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const members = groupForm.membersText.split(',').map(m => m.trim()).filter(Boolean);
    if (!groupForm.name.trim()) { setError('Enter a group name.'); return; }
    if (members.length < 2) { setError('Enter at least 2 member names, comma-separated.'); return; }
    setCreatingGroup(true);
    try {
      const res = await fetch(`${API}/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: groupForm.name.trim(), members }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not create group.'); return; }
      setGroupForm({ name: '', membersText: '' });
      await loadData();
      setSelectedGroupId(data.id);
    } catch {
      setError('Could not reach the backend.');
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!groupDetail) return;
    const paise = rupeesToPaise(expenseForm.amount);
    if (!expenseForm.description.trim()) { setError('Enter an expense description.'); return; }
    if (!paise) { setError('Enter a valid amount greater than ₹0.'); return; }
    if (!expenseForm.paidBy) { setError('Select who paid.'); return; }

    let splits: { memberId: number; amount: number }[] | undefined;
    if (expenseForm.splitType === 'custom') {
      splits = groupDetail.members.map(m => ({
        memberId: m.id,
        amount: rupeesToPaise(expenseForm.customSplits[m.id] || '0') ?? 0,
      }));
      const total = splits.reduce((sum, s) => sum + s.amount, 0);
      if (total !== paise) {
        setError(`Custom splits total ${formatPaise(total)} but the expense is ${formatPaise(paise)}. They must match exactly.`);
        return;
      }
    }

    setAddingExpense(true);
    try {
      const res = await fetch(`${API}/groups/${groupDetail.group.id}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: expenseForm.description.trim(),
          amount: paise,
          paidBy: Number(expenseForm.paidBy),
          splitType: expenseForm.splitType,
          splits,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not add expense.'); return; }
      setExpenseForm({ description: '', amount: '', paidBy: '', splitType: 'equal', customSplits: {} });
      await loadGroupDetail(groupDetail.group.id);
    } catch {
      setError('Could not reach the backend.');
    } finally {
      setAddingExpense(false);
    }
  };

  const handleSettleUp = async () => {
    if (!groupDetail) return;
    setError('');
    setSettling(true);
    try {
      const res = await fetch(`${API}/groups/${groupDetail.group.id}/settle`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not generate settlements.'); return; }
      await loadGroupDetail(groupDetail.group.id);
    } catch {
      setError('Could not reach the backend.');
    } finally {
      setSettling(false);
    }
  };

  const toggleSettlementStatus = async (settlement: Settlement) => {
    if (!groupDetail) return;
    const newStatus = settlement.status === 'paid' ? 'pending' : 'paid';
    try {
      const res = await fetch(`${API}/groups/settlements/${settlement.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) await loadGroupDetail(groupDetail.group.id);
    } catch {
      setError('Could not update settlement status.');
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

  const memberName = (id: number) => groupDetail?.members.find(m => m.id === id)?.name || `#${id}`;

  return (
    <div style={s.page}>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        input::placeholder, textarea::placeholder { color: #6b6b76; }
        input:focus, select:focus, textarea:focus { border-color: #8b5cf6 !important; box-shadow: 0 0 0 3px rgba(139,92,246,0.15); }
        button:hover:not(:disabled) { filter: brightness(1.1); transform: translateY(-1px); }
        button:active:not(:disabled) { transform: translateY(0); }
        .row:hover { background: rgba(255,255,255,0.05) !important; }
        .modalOverlay { animation: fadeIn 0.15s ease; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        select { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12); border-radius: 12px; padding: 12px 14px; color: #f5f5f7; font-size: 14px; outline: none; }
        .groupPill { cursor: pointer; }
      `}</style>

      <div style={s.container}>
        <header style={s.header}>
          <div style={s.logo}>
            <div style={s.logoIcon}>₹</div>
            <span style={s.brand}>Ledger</span>
          </div>
          <span style={s.badge}>Round 1 · Transactions + Budgeting + Splitting</span>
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
              {sameAccountWarning && <div style={s.inlineWarning}>⚠ Cannot transfer to the same account.</div>}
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
                        <div style={{ ...s.progressFill, width: `${Math.min(b.percentUsed, 100)}%`, background: statusColor(b.status) }} />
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

            {/* ---------------- BILL SPLITTING ---------------- */}
            <section style={s.card}>
              <h2 style={s.sectionTitle}>Bill Splitting</h2>
              <p style={s.subtext}>Create a group, log shared expenses (equal or custom split), and settle up with the minimum number of payments.</p>

              <form onSubmit={handleCreateGroup} style={{ ...s.form, marginBottom: 20 }}>
                <div style={s.field}>
                  <label style={s.label}>Group Name</label>
                  <input style={s.input} placeholder="e.g. Goa Trip" value={groupForm.name}
                    onChange={e => setGroupForm({ ...groupForm, name: e.target.value })} required />
                </div>
                <div style={{ ...s.field, flex: '2 1 260px' }}>
                  <label style={s.label}>Members (comma-separated)</label>
                  <input style={s.input} placeholder="e.g. Aditi, Rahul, Meera" value={groupForm.membersText}
                    onChange={e => setGroupForm({ ...groupForm, membersText: e.target.value })} required />
                </div>
                <button type="submit" disabled={creatingGroup} style={s.buttonSecondaryAccent}>
                  {creatingGroup ? 'Creating…' : 'Create Group'}
                </button>
              </form>

              {groups.length === 0 ? (
                <div style={s.emptyText}>No groups yet — create one above.</div>
              ) : (
                <div style={s.groupPills}>
                  {groups.map(g => (
                    <div
                      key={g.id}
                      className="groupPill"
                      onClick={() => setSelectedGroupId(g.id === selectedGroupId ? null : g.id)}
                      style={{
                        ...s.groupPill,
                        ...(g.id === selectedGroupId ? s.groupPillActive : {}),
                      }}
                    >
                      {g.name} <span style={s.groupPillCount}>{g.members.length} members</span>
                    </div>
                  ))}
                </div>
              )}

              {groupDetail && (
                <div style={s.groupDetailBox}>
                  <div style={s.groupDetailHeader}>
                    <h3 style={s.groupDetailTitle}>{groupDetail.group.name}</h3>
                    <span style={s.groupMembersList}>
                      {groupDetail.members.map(m => m.name).join(' · ')}
                    </span>
                  </div>

                  {/* Balances */}
                  <div style={s.balanceGrid}>
                    {groupDetail.balances.map(b => {
                      const bal = BigInt(b.balance);
                      const isPositive = bal > 0n;
                      const isZero = bal === 0n;
                      return (
                        <div key={b.memberId} style={s.balanceCard}>
                          <div style={s.balanceName}>{b.name}</div>
                          <div style={{
                            ...s.balanceAmount,
                            color: isZero ? '#a1a1aa' : isPositive ? '#4ade80' : '#f87171',
                          }}>
                            {isZero ? 'Settled up' : isPositive ? `is owed ${formatPaise(bal.toString())}` : `owes ${formatPaise((-bal).toString())}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add expense */}
                  <h4 style={s.subSectionTitle}>Add Expense</h4>
                  <form onSubmit={handleAddExpense} style={{ ...s.form, marginBottom: 12 }}>
                    <div style={{ ...s.field, flex: '2 1 200px' }}>
                      <label style={s.label}>Description</label>
                      <input style={s.input} placeholder="e.g. Dinner at Beach Shack" value={expenseForm.description}
                        onChange={e => setExpenseForm({ ...expenseForm, description: e.target.value })} required />
                    </div>
                    <div style={s.field}>
                      <label style={s.label}>Amount</label>
                      <input style={s.input} placeholder="₹ 0.00" value={expenseForm.amount}
                        onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })} required />
                    </div>
                    <div style={s.field}>
                      <label style={s.label}>Paid By</label>
                      <select value={expenseForm.paidBy} onChange={e => setExpenseForm({ ...expenseForm, paidBy: e.target.value })} required>
                        <option value="">Select member</option>
                        {groupDetail.members.map(m => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    </div>
                    <div style={s.field}>
                      <label style={s.label}>Split Type</label>
                      <select value={expenseForm.splitType}
                        onChange={e => setExpenseForm({ ...expenseForm, splitType: e.target.value as 'equal' | 'custom' })}>
                        <option value="equal">Equal</option>
                        <option value="custom">Custom</option>
                      </select>
                    </div>
                    <button type="submit" disabled={addingExpense} style={s.button}>
                      {addingExpense ? 'Adding…' : 'Add Expense'}
                    </button>
                  </form>

                  {expenseForm.splitType === 'custom' && (
                    <div style={s.customSplitBox}>
                      <div style={s.subtext}>Enter each member's exact share (must sum to the total amount):</div>
                      <div style={s.customSplitGrid}>
                        {groupDetail.members.map(m => (
                          <div key={m.id} style={s.field}>
                            <label style={s.label}>{m.name}</label>
                            <input
                              style={s.input}
                              placeholder="₹ 0.00"
                              value={expenseForm.customSplits[m.id] || ''}
                              onChange={e => setExpenseForm({
                                ...expenseForm,
                                customSplits: { ...expenseForm.customSplits, [m.id]: e.target.value },
                              })}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Expense history */}
                  <h4 style={s.subSectionTitle}>Expenses</h4>
                  {groupDetail.expenses.length === 0 ? (
                    <div style={s.emptyText}>No expenses logged yet.</div>
                  ) : (
                    <div style={s.list}>
                      {groupDetail.expenses.map(exp => (
                        <div key={exp.id} className="row" style={s.row}>
                          <div style={s.rowLeft}>
                            <div style={s.rowIcon}>🧾</div>
                            <div>
                              <div style={s.rowFlow}>
                                {exp.description}
                                <span style={s.categoryTag}>{exp.split_type}</span>
                              </div>
                              <div style={s.rowDate}>
                                Paid by {memberName(exp.paid_by)} · {new Date(exp.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                              </div>
                            </div>
                          </div>
                          <div style={s.rowRight}>
                            <div style={s.rowAmount}>{formatPaise(exp.amount)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Settle up */}
                  <div style={s.settleHeaderRow}>
                    <h4 style={s.subSectionTitle}>Settlements</h4>
                    <button onClick={handleSettleUp} disabled={settling} style={s.buttonSecondaryAccent}>
                      {settling ? 'Calculating…' : 'Settle Up'}
                    </button>
                  </div>
                  <p style={s.subtext}>Generates the minimum number of payments needed to clear all balances.</p>

                  {groupDetail.settlements.length === 0 ? (
                    <div style={s.emptyText}>No settlements generated yet — click "Settle Up" above.</div>
                  ) : (
                    <div style={s.list}>
                      {groupDetail.settlements.map(st => (
                        <div key={st.id} className="row" style={s.row}>
                          <div style={s.rowLeft}>
                            <div style={s.rowIcon}>→</div>
                            <div>
                              <div style={s.rowFlow}>
                                {memberName(st.from_member_id)} pays {memberName(st.to_member_id)}
                              </div>
                              <div style={s.rowDate}>
                                {st.settled_at ? `Settled ${new Date(st.settled_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Not yet settled'}
                              </div>
                            </div>
                          </div>
                          <div style={s.rowRight}>
                            <div style={s.rowAmount}>{formatPaise(st.amount)}</div>
                            <button
                              onClick={() => toggleSettlementStatus(st)}
                              style={{
                                ...s.settlementToggle,
                                color: st.status === 'paid' ? '#4ade80' : '#fbbf24',
                                background: st.status === 'paid' ? 'rgba(74,222,128,0.15)' : 'rgba(251,191,36,0.15)',
                              }}
                            >
                              {st.status === 'paid' ? '✓ Paid' : 'Mark Paid'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
            {/* -------------- END BILL SPLITTING -------------- */}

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
            <div style={s.modalRow}><span style={s.modalLabel}>From</span><span style={s.modalValue}>{fromAccount.name} (#{fromAccount.id})</span></div>
            <div style={s.modalRow}><span style={s.modalLabel}>To</span><span style={s.modalValue}>{toAccount ? `${toAccount.name} (#${toAccount.id})` : `Account #${form.toAccountId}`}</span></div>
            <div style={s.modalRow}><span style={s.modalLabel}>Amount</span><span style={s.modalValue}>{paiseAmount ? formatPaise(paiseAmount) : '—'}</span></div>
            {form.category && <div style={s.modalRow}><span style={s.modalLabel}>Category</span><span style={s.modalValue}>{form.category}</span></div>}
            <div style={s.modalDivider} />
            <div style={s.modalRow}><span style={s.modalLabel}>Balance before</span><span style={s.modalValue}>{formatPaise(fromAccount.balance)}</span></div>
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
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 10 },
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
  subSectionTitle: { fontSize: 14, fontWeight: 700, marginTop: 24, marginBottom: 12 },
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
  rowRight: { textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 },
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
  // Bill splitting specific
  groupPills: { display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 8 },
  groupPill: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 999, padding: '8px 16px', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 },
  groupPillActive: { background: 'rgba(139,92,246,0.2)', border: '1px solid rgba(139,92,246,0.5)', color: '#c4b5fd' },
  groupPillCount: { fontSize: 11, color: '#71717a', fontWeight: 400 },
  groupDetailBox: { marginTop: 24, paddingTop: 24, borderTop: '1px solid rgba(255,255,255,0.08)' },
  groupDetailHeader: { marginBottom: 18 },
  groupDetailTitle: { fontSize: 18, fontWeight: 800, margin: 0, marginBottom: 6 },
  groupMembersList: { fontSize: 12, color: '#a1a1aa' },
  balanceGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, marginBottom: 20 },
  balanceCard: { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: '12px 14px' },
  balanceName: { fontSize: 13, fontWeight: 700, marginBottom: 4 },
  balanceAmount: { fontSize: 12, fontWeight: 600 },
  customSplitBox: { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: 16, marginBottom: 20 },
  customSplitGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 12 },
  settleHeaderRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 4 },
  settlementToggle: { border: 'none', borderRadius: 8, padding: '4px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer', height: 'auto' },
};

export default App;
