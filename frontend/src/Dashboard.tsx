import { useEffect, useMemo, useState } from 'react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const API = 'http://localhost:3000/api';
const DEMO_OWNER_TOKEN = 'sailors-demo-owner';

function getOwnerToken(): string {
  let token = localStorage.getItem('ownerToken');
  if (!token) { token = DEMO_OWNER_TOKEN; localStorage.setItem('ownerToken', token); }
  return token;
}

interface Account { id: string; name: string; balance: string; }
interface Transaction { id: number; from_account_id: string; to_account_id: string; amount: string; status: string; category: string | null; description: string | null; merchant: string | null; created_at: string; }
interface Budget { id: number; category: string; month: string; limit: string; spent: string; remaining: string; percentUsed: number; status: 'ok' | 'warning' | 'exceeded'; }
interface GroupMember { id: number; group_id: number; name: string; }
interface Group { id: number; name: string; created_at: string; members: GroupMember[]; }
interface ExpenseSplit { id?: number; expense_id?: number; memberId?: number; member_id?: number; amount_owed?: number; amount?: number; }
interface Expense { id: number; group_id: number; description: string; amount: string; paid_by: number; split_type: string; created_at: string; splits: ExpenseSplit[]; }
interface Balance { memberId: number; name: string; balance: string; }
interface Settlement { id: number; group_id: number; from_member_id: number; to_member_id: number; amount: string; status: 'pending' | 'paid'; created_at: string; settled_at: string | null; }
interface GroupDetail { group: Group; members: GroupMember[]; expenses: Expense[]; balances: Balance[]; settlements: Settlement[]; }
interface ImportedTransaction { id: number; source_file: string; source_type: string; merchant: string | null; description: string | null; amount: string; transaction_date: string | null; category: string | null; is_recurring: boolean; created_at: string; }
interface AnalyticsSummary { byCategory: { category: string; total: string; count: string }[]; byMonth: { month: string; total: string }[]; topMerchants: { merchant: string; total: string; count: string }[]; recurring: ImportedTransaction[]; }

const CATEGORY_OPTIONS = ['uncategorized', 'food & dining', 'transport', 'shopping', 'entertainment', 'rent', 'utilities', 'healthcare', 'education', 'income'];
const PIE_COLORS = ['#ef4444', '#f87171', '#dc2626', '#fca5a5', '#991b1b', '#fee2e2', '#b91c1c', '#fecaca', '#7f1d1d', '#fef2f2'];
const RECURRING_PAGE_SIZE = 5;

const TABS = [
  { id: 'overview', label: 'Overview', icon: '🏠' },
  { id: 'transfer', label: 'Transfer', icon: '💸' },
  { id: 'budgets', label: 'Budgets', icon: '🎯' },
  { id: 'splits', label: 'Bill Splitting', icon: '👥' },
  { id: 'imports', label: 'Imports & Analytics', icon: '📊' },
  { id: 'history', label: 'History', icon: '🔍' },
] as const;
type TabId = typeof TABS[number]['id'];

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
function titleCase(str: string | null | undefined): string {
  if (!str) return 'Uncategorized';
  return str.replace(/\b\w/g, (c) => c.toUpperCase());
}
function isToday(dateStr: string) {
  const d = new Date(dateStr); const now = new Date();
  return d.toDateString() === now.toDateString();
}
function currentMonthLabel() { return new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); }
function metricColor(v: number) { if (v >= 70) return '#4ade80'; if (v >= 40) return '#fbbf24'; return '#f87171'; }
function insightIcon(severity: string) { if (severity === 'positive') return '📈'; if (severity === 'warning') return '⚠️'; return '💡'; }

interface DashboardProps { userName: string; onLogout: () => void; }

function Dashboard({ userName, onLogout }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [ownerToken] = useState<string>(() => getOwnerToken());
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [myAccounts, setMyAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [form, setForm] = useState({ fromAccountId: '', toAccountId: '', amount: '', category: '', description: '', merchant: '' });
  const [budgetForm, setBudgetForm] = useState({ category: '', limit: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingBudget, setSavingBudget] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [insights, setInsights] = useState<any>(null);
  const [txnFilters, setTxnFilters] = useState({ search: '', category: '', accountId: '', fromDate: '', toDate: '', minAmount: '', maxAmount: '' });
  const [editingTxnId, setEditingTxnId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ category: '', description: '', merchant: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [groupDetail, setGroupDetail] = useState<GroupDetail | null>(null);
  const [groupForm, setGroupForm] = useState({ name: '', membersText: '' });
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [expenseForm, setExpenseForm] = useState({ description: '', amount: '', paidBy: '', splitType: 'equal' as 'equal' | 'custom', customSplits: {} as Record<number, string> });
  const [addingExpense, setAddingExpense] = useState(false);
  const [settling, setSettling] = useState(false);
  const [importedTxns, setImportedTxns] = useState<ImportedTransaction[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [detectingRecurring, setDetectingRecurring] = useState(false);
  const [recurringPage, setRecurringPage] = useState(0);

  const buildTxnQuery = () => {
    const params = new URLSearchParams();
    if (txnFilters.search) params.set('search', txnFilters.search);
    if (txnFilters.category) params.set('category', txnFilters.category);
    if (txnFilters.accountId) params.set('accountId', txnFilters.accountId);
    if (txnFilters.fromDate) params.set('fromDate', txnFilters.fromDate);
    if (txnFilters.toDate) params.set('toDate', txnFilters.toDate);
    if (txnFilters.minAmount) params.set('minAmount', String(rupeesToPaise(txnFilters.minAmount) ?? ''));
    if (txnFilters.maxAmount) params.set('maxAmount', String(rupeesToPaise(txnFilters.maxAmount) ?? ''));
    return params.toString();
  };

  const safeArray = (v: any) => (Array.isArray(v) ? v : []);
  const safeObject = (v: any) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

  const loadData = async () => {
    try {
      const q = buildTxnQuery();
      const [a, mine, t, b, g, imp, sum, ins] = await Promise.all([
        fetch(`${API}/accounts`).then(r => r.json()).catch(() => []),
        fetch(`${API}/accounts/mine`, { headers: { 'X-Owner-Token': ownerToken } }).then(r => r.json()).catch(() => []),
        fetch(`${API}/transactions${q ? `?${q}` : ''}`).then(r => r.json()).catch(() => []),
        fetch(`${API}/budgets`).then(r => r.json()).catch(() => []),
        fetch(`${API}/groups`).then(r => r.json()).catch(() => []),
        fetch(`${API}/imports`).then(r => r.json()).catch(() => []),
        fetch(`${API}/analytics/summary`).then(r => r.json()).catch(() => null),
        fetch(`${API}/insights/summary`).then(r => r.json()).catch(() => null),
      ]);
      setAccounts(safeArray(a)); setMyAccounts(safeArray(mine)); setTransactions(safeArray(t));
      setBudgets(safeArray(b)); setGroups(safeArray(g)); setImportedTxns(safeArray(imp));
      setAnalytics(safeObject(sum)); setInsights(safeObject(ins));
    } catch { setError('Could not reach the backend. Is it running?'); }
    finally { setLoading(false); }
  };

  const loadGroupDetail = async (groupId: number) => {
    try {
      const res = await fetch(`${API}/groups/${groupId}`);
      const data = await res.json();
      if (res.ok) setGroupDetail(data);
    } catch { setError('Could not load group details.'); }
  };

  useEffect(() => { loadData(); }, []);
  useEffect(() => {
    if (selectedGroupId !== null) loadGroupDetail(selectedGroupId);
    else setGroupDetail(null);
  }, [selectedGroupId]);

  const sameAccountWarning = form.fromAccountId && form.toAccountId && form.fromAccountId === form.toAccountId;
  const paiseAmount = useMemo(() => rupeesToPaise(form.amount), [form.amount]);
  const fromAccount = accounts.find(a => a.id === form.fromAccountId);
  const toAccount = accounts.find(a => a.id === form.toAccountId);
  const accountName = (id: string) => accounts.find(a => a.id === id)?.name || `${id.slice(0, 8)}…`;

  const openConfirm = (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    if (sameAccountWarning) { setError('Cannot transfer to the same account.'); return; }
    if (!paiseAmount) { setError('Enter a valid amount greater than ₹0.'); return; }
    if (!fromAccount) { setError('From account not found.'); return; }
    setShowConfirm(true);
  };

  const confirmTransfer = async () => {
    setSubmitting(true); setError(''); setSuccess('');
    try {
      const res = await fetch(`${API}/transactions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
        body: JSON.stringify({ fromAccountId: form.fromAccountId, toAccountId: form.toAccountId, amount: paiseAmount, category: form.category || null, description: form.description || null, merchant: form.merchant || null, idempotencyKey }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Transfer failed. Please try again.'); setShowConfirm(false); return; }
      setSuccess(`Transfer #${data.id} completed — ${formatPaise(data.amount)} sent successfully.`);
      setForm({ fromAccountId: '', toAccountId: '', amount: '', category: '', description: '', merchant: '' });
      setIdempotencyKey(crypto.randomUUID()); setShowConfirm(false); await loadData();
    } catch { setError('Could not reach the backend.'); setShowConfirm(false); }
    finally { setSubmitting(false); }
  };

  const handleBudgetSave = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    const paiseLimit = rupeesToPaise(budgetForm.limit);
    if (!budgetForm.category.trim()) { setError('Enter a category name for the budget.'); return; }
    if (!paiseLimit) { setError('Enter a valid budget limit greater than ₹0.'); return; }
    setSavingBudget(true);
    try {
      const res = await fetch(`${API}/budgets`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: budgetForm.category.trim(), limit: paiseLimit }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not save budget.'); return; }
      setBudgetForm({ category: '', limit: '' }); await loadData();
    } catch { setError('Could not reach the backend.'); }
    finally { setSavingBudget(false); }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    const members = groupForm.membersText.split(',').map(m => m.trim()).filter(Boolean);
    if (!groupForm.name.trim()) { setError('Enter a group name.'); return; }
    if (members.length < 2) { setError('Enter at least 2 member names, comma-separated.'); return; }
    setCreatingGroup(true);
    try {
      const res = await fetch(`${API}/groups`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: groupForm.name.trim(), members }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not create group.'); return; }
      setGroupForm({ name: '', membersText: '' }); await loadData(); setSelectedGroupId(data.id);
    } catch { setError('Could not reach the backend.'); }
    finally { setCreatingGroup(false); }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    if (!groupDetail) return;
    const paise = rupeesToPaise(expenseForm.amount);
    if (!expenseForm.description.trim()) { setError('Enter an expense description.'); return; }
    if (!paise) { setError('Enter a valid amount greater than ₹0.'); return; }
    if (!expenseForm.paidBy) { setError('Select who paid.'); return; }
    let splits: { memberId: number; amount: number }[] | undefined;
    if (expenseForm.splitType === 'custom') {
      splits = groupDetail.members.map(m => ({ memberId: m.id, amount: rupeesToPaise(expenseForm.customSplits[m.id] || '0') ?? 0 }));
      const total = splits.reduce((sum, sp) => sum + sp.amount, 0);
      if (total !== paise) { setError(`Custom splits total ${formatPaise(total)} but the expense is ${formatPaise(paise)}. They must match exactly.`); return; }
    }
    setAddingExpense(true);
    try {
      const res = await fetch(`${API}/groups/${groupDetail.group.id}/expenses`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: expenseForm.description.trim(), amount: paise, paidBy: Number(expenseForm.paidBy), splitType: expenseForm.splitType, splits }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not add expense.'); return; }
      setExpenseForm({ description: '', amount: '', paidBy: '', splitType: 'equal', customSplits: {} });
      await loadGroupDetail(groupDetail.group.id);
    } catch { setError('Could not reach the backend.'); }
    finally { setAddingExpense(false); }
  };

  const handleSettleUp = async () => {
    if (!groupDetail) return;
    setError(''); setSettling(true);
    try {
      const res = await fetch(`${API}/groups/${groupDetail.group.id}/settle`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not generate settlements.'); return; }
      await loadGroupDetail(groupDetail.group.id);
    } catch { setError('Could not reach the backend.'); }
    finally { setSettling(false); }
  };

  const toggleSettlementStatus = async (settlement: Settlement) => {
    if (!groupDetail) return;
    const newStatus = settlement.status === 'paid' ? 'pending' : 'paid';
    try {
      const res = await fetch(`${API}/groups/settlements/${settlement.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) await loadGroupDetail(groupDetail.group.id);
    } catch { setError('Could not update settlement status.'); }
  };

  const startEditTxn = (t: Transaction) => {
    setEditingTxnId(t.id);
    setEditForm({ category: t.category || '', description: t.description || '', merchant: t.merchant || '' });
  };

  const saveEditTxn = async (id: number) => {
    setSavingEdit(true); setError('');
    try {
      const res = await fetch(`${API}/transactions/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not save changes.'); return; }
      setEditingTxnId(null); await loadData();
    } catch { setError('Could not reach the backend.'); }
    finally { setSavingEdit(false); }
  };

  const exportCsv = () => {
    const q = buildTxnQuery();
    window.open(`${API}/transactions/export${q ? `?${q}` : ''}`, '_blank');
  };

  const applyFilters = () => { loadData(); };
  const clearFilters = () => {
    setTxnFilters({ search: '', category: '', accountId: '', fromDate: '', toDate: '', minAmount: '', maxAmount: '' });
    setTimeout(loadData, 0);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'csv' | 'pdf') => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploadingFile(true); setError(''); setSuccess('');
    try {
      const formData = new FormData(); formData.append('file', file);
      const res = await fetch(`${API}/imports/${type}`, { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Import failed.'); return; }
      setSuccess(`Imported ${data.imported} transactions from ${file.name}.`); await loadData();
    } catch { setError('Could not reach the backend.'); }
    finally { setUploadingFile(false); e.target.value = ''; }
  };

  const updateImportCategory = async (id: number, category: string) => {
    try {
      await fetch(`${API}/imports/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category }) });
      await loadData();
    } catch { setError('Could not update category.'); }
  };

  const runRecurringDetection = async () => {
    setDetectingRecurring(true); setError('');
    try { await fetch(`${API}/imports/detect-recurring`, { method: 'POST' }); setRecurringPage(0); await loadData(); }
    catch { setError('Could not run recurring detection.'); }
    finally { setDetectingRecurring(false); }
  };

  const deleteImport = async (id: number) => {
    try { await fetch(`${API}/imports/${id}`, { method: 'DELETE' }); await loadData(); }
    catch { setError('Could not delete import row.'); }
  };

  const todaysTx = transactions.filter(t => isToday(t.created_at));
  const successfulTx = transactions.filter(t => t.status === 'completed');
  const totalLiquidity = myAccounts.reduce((sum, a) => sum + Number(BigInt(a.balance)), 0);
  const alertBudgets = budgets.filter(b => b.status === 'warning' || b.status === 'exceeded');
  const statusColor = (status: string) => status === 'exceeded' ? '#f87171' : status === 'warning' ? '#fbbf24' : '#4ade80';
  const statusBg = (status: string) => status === 'exceeded' ? 'rgba(248,113,113,0.15)' : status === 'warning' ? 'rgba(251,191,36,0.15)' : 'rgba(74,222,128,0.15)';
  const memberName = (id: number) => groupDetail?.members.find(m => m.id === id)?.name || `#${id}`;
  const pieData = (analytics?.byCategory || []).map(c => ({ name: titleCase(c.category), value: Number(c.total) / 100 }));
  const barData = (analytics?.byMonth || []).map(m => ({ month: m.month, total: Number(m.total) / 100 }));
  const recurringList = analytics?.recurring || [];
  const recurringTotalPages = Math.max(1, Math.ceil(recurringList.length / RECURRING_PAGE_SIZE));
  const safeRecurringPage = Math.min(recurringPage, recurringTotalPages - 1);
  const recurringPageItems = recurringList.slice(safeRecurringPage * RECURRING_PAGE_SIZE, safeRecurringPage * RECURRING_PAGE_SIZE + RECURRING_PAGE_SIZE);

  const EmptyState = ({ icon, text }: { icon: string; text: string }) => (
    <div style={s.emptyState}><div style={s.emptyStateIcon}>{icon}</div><div style={s.emptyStateText}>{text}</div></div>
  );

  return (
    <div style={s.page}>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        input::placeholder, textarea::placeholder { color: #6b6b76; }
        input:focus, select:focus, textarea:focus { border-color: #ef4444 !important; box-shadow: 0 0 0 3px rgba(239,68,68,0.15); }
        button:hover:not(:disabled) { filter: brightness(1.1); transform: translateY(-1px); }
        button:active:not(:disabled) { transform: translateY(0); }
        button:disabled { opacity: 0.5; cursor: not-allowed; }
        select { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12); border-radius: 12px; padding: 12px 14px; color: #f5f5f7; font-size: 14px; outline: none; }
        input[type="date"] { color-scheme: dark; }
        @keyframes float3d { 0%,100%{transform:translateY(0) rotateX(0)} 50%{transform:translateY(-10px) rotateX(3deg)} }
        @keyframes tabIn { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }
        @keyframes orbFloat1 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(30px,-40px)} }
        @keyframes orbFloat2 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(-40px,30px)} }
        @keyframes ringGrow { from{stroke-dasharray:0 377} }
        .tabButton { transition:all 0.2s ease; }
        .tabButton:hover:not(.active) { background:rgba(255,255,255,0.05); color:#f5f5f7; }
        .card3d { transition:transform 0.35s cubic-bezier(0.2,0.8,0.2,1), box-shadow 0.35s ease, border-color 0.35s ease; transform-style:preserve-3d; }
        .card3d:hover { transform:translateY(-6px) rotateX(2deg); border-color:rgba(239,68,68,0.4) !important; box-shadow:0 24px 60px rgba(0,0,0,0.5), 0 0 0 1px rgba(239,68,68,0.2) inset !important; }
        .tabPanel { animation: tabIn 0.4s ease-out; }
        .row:hover { background: rgba(255,255,255,0.05) !important; border-color: rgba(239,68,68,0.25) !important; }
        .scoreRing { animation: ringGrow 1.2s ease-out; }
        .uploadLabel:hover { filter: brightness(1.1); }
        .orb1 { animation: orbFloat1 14s ease-in-out infinite; }
        .orb2 { animation: orbFloat2 18s ease-in-out infinite; }
        .accountFloat { animation: float3d 6s ease-in-out infinite; }
      `}</style>

      <div className="orb1" style={{ ...s.bgOrb, top: '-15%', right: '-10%', background: 'radial-gradient(circle,rgba(220,38,38,0.22),transparent 70%)' }} />
      <div className="orb2" style={{ ...s.bgOrb, bottom: '-15%', left: '-10%', background: 'radial-gradient(circle,rgba(239,68,68,0.18),transparent 70%)' }} />

      <header style={s.header}>
        <div style={s.logo}>
          <div style={s.logoIcon}>₹</div>
          <div>
            <div style={s.brand}>Ledger</div>
            <div style={s.brandSub}>Personal finance, unified</div>
          </div>
        </div>
        <div style={s.headerRight}>
          <span style={s.liveDot} />
          <span style={s.badge}>Live · Connected</span>
          <span style={{ fontSize: 13, color: '#fca5a5', fontWeight: 600 }}>👤 {userName}</span>
          <button onClick={onLogout} style={{ background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '6px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Sign Out</button>
        </div>
      </header>

      <nav style={s.tabBar}>
        {TABS.map(tab => (
          <button key={tab.id} className={`tabButton ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
            style={{ ...s.tabButton, ...(activeTab === tab.id ? s.tabButtonActive : {}) }}>
            <span style={s.tabIcon}>{tab.icon}</span><span>{tab.label}</span>
          </button>
        ))}
      </nav>

      <div style={s.container}>
        {error && <div style={s.alertError}>⚠ {error}</div>}
        {success && <div style={s.alertSuccess}>✓ {success}</div>}
        {alertBudgets.length > 0 && activeTab !== 'budgets' && (
          <div style={s.notifyBanner}>
            <span style={{ fontWeight: 700 }}>Budget alerts:</span>{' '}
            {alertBudgets.map((b, i) => (
              <span key={b.id}>
                {titleCase(b.category)} is {b.status === 'exceeded' ? 'over its limit' : `at ${b.percentUsed.toFixed(0)}%`}
                {i < alertBudgets.length - 1 ? ', ' : ''}
              </span>
            ))}
          </div>
        )}

        {loading ? <div style={s.loading}>Loading your dashboard…</div> : (
          <>
            {activeTab === 'overview' && (
              <div className="tabPanel">
                {insights && (
                  <section className="card3d" style={s.card}>
                    <div style={s.sectionTitleRow}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ ...s.sectionIcon, background: 'rgba(239,68,68,0.18)' }}>🧠</span>
                        <h2 style={s.sectionTitleFlat}>Financial Health Score</h2>
                      </div>
                    </div>
                    <p style={s.subtext}>A live composite of five signals — savings, budgeting, liquidity, diversity, and stability.</p>
                    <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', alignItems: 'center', marginBottom: 22 }}>
                      <div style={{ position: 'relative', width: 170, height: 170, flexShrink: 0 }}>
                        <svg width="170" height="170" viewBox="0 0 140 140" style={{ filter: `drop-shadow(0 0 20px ${insights.healthScore?.overall >= 80 ? 'rgba(74,222,128,0.45)' : insights.healthScore?.overall >= 60 ? 'rgba(239,68,68,0.5)' : insights.healthScore?.overall >= 40 ? 'rgba(251,191,36,0.45)' : 'rgba(248,113,113,0.45)'})` }}>
                          <circle cx="70" cy="70" r="60" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
                          <circle className="scoreRing" cx="70" cy="70" r="60" fill="none"
                            stroke={insights.healthScore?.overall >= 80 ? '#4ade80' : insights.healthScore?.overall >= 60 ? '#ef4444' : insights.healthScore?.overall >= 40 ? '#fbbf24' : '#f87171'}
                            strokeWidth="14" strokeLinecap="round"
                            strokeDasharray={`${((insights.healthScore?.overall || 0) / 100) * 377} 377`}
                            transform="rotate(-90 70 70)" />
                        </svg>
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                          <div style={{ fontSize: 42, fontWeight: 800, letterSpacing: '-0.02em' }}>{insights.healthScore?.overall ?? '—'}</div>
                          <div style={{ fontSize: 11, color: '#a1a1aa', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700 }}>{insights.healthScore?.grade ?? ''}</div>
                        </div>
                      </div>
                      <div style={{ flex: 1, minWidth: 260, display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {Object.entries(insights.healthScore?.breakdown || {}).map(([k, v]: any) => (
                          <div key={k}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#c4c4cc', marginBottom: 4 }}>
                              <span>{k.replace(/([A-Z])/g, ' $1').replace(/^./, (c: string) => c.toUpperCase())}</span>
                              <span style={{ fontWeight: 700, color: metricColor(v as number) }}>{v as number}</span>
                            </div>
                            <div style={{ height: 7, borderRadius: 999, background: 'rgba(255,255,255,0.07)' }}>
                              <div style={{ height: '100%', width: `${v}%`, borderRadius: 999, background: metricColor(v as number), transition: 'width 0.6s ease' }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {(insights.insights || []).map((ins: any, i: number) => (
                      <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '11px 14px', borderRadius: 10, marginBottom: 8, fontSize: 12.5,
                        background: ins.severity === 'warning' ? 'rgba(251,191,36,0.1)' : ins.severity === 'positive' ? 'rgba(74,222,128,0.1)' : 'rgba(239,68,68,0.1)',
                        color: ins.severity === 'warning' ? '#fde68a' : ins.severity === 'positive' ? '#86efac' : '#fca5a5',
                        border: `1px solid ${ins.severity === 'warning' ? 'rgba(251,191,36,0.25)' : ins.severity === 'positive' ? 'rgba(74,222,128,0.25)' : 'rgba(239,68,68,0.25)'}` }}>
                        <span>{insightIcon(ins.severity)}</span><span>{ins.message}</span>
                      </div>
                    ))}
                    {(insights.anomalies || []).map((an: any) => (
                      <div key={an.id} style={{ display: 'flex', gap: 10, padding: '11px 14px', borderRadius: 10, marginBottom: 8, fontSize: 12.5, background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.25)', color: '#fca5a5' }}>
                        <span>🚨</span><span>{an.message}</span>
                      </div>
                    ))}
                    {(insights.forecast || []).length > 0 && (
                      <div style={{ marginTop: 18 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, color: '#e4e4e7' }}>📅 Next Month Forecast</div>
                        {insights.forecast.map((f: any) => (
                          <div key={f.category} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 2px', fontSize: 12.5, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                            <span style={{ color: '#a1a1aa' }}>{f.category}</span>
                            <span style={{ fontWeight: 700 }}>{formatPaise(f.predicted)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                <section style={s.statsGrid}>
                  {[
                    { icon: '💸', bg: 'rgba(239,68,68,0.15)', label: "Today's Transfers", value: todaysTx.length },
                    { icon: '💰', bg: 'rgba(255,255,255,0.08)', label: 'Volume Today', value: formatPaise(todaysTx.reduce((sum, t) => sum + Number(BigInt(t.amount)), 0)) },
                    { icon: '✅', bg: 'rgba(74,222,128,0.15)', label: 'Successful Transfers', value: successfulTx.length },
                    { icon: '🏦', bg: 'rgba(251,191,36,0.15)', label: 'Active Accounts', value: myAccounts.length },
                  ].map((st, i) => (
                    <div key={i} className="card3d" style={s.statCard}>
                      <div style={s.statIconRow}><span style={{ ...s.statIcon, background: st.bg }}>{st.icon}</span></div>
                      <div style={s.statLabel}>{st.label}</div>
                      <div style={s.statValue}>{st.value}</div>
                    </div>
                  ))}
                </section>

                <section className="card3d" style={s.liquidityCard}>
                  <div style={s.liquidityTop}>
                    <span style={s.sectionTitleSmall}>💧 Liquidity Overview</span>
                    <span style={s.liquidityTotal}>{formatPaise(totalLiquidity)}</span>
                  </div>
                  <div style={s.liquidityBar}>
                    {accounts.map((a, i) => {
                      const pct = totalLiquidity > 0 ? (Number(BigInt(a.balance)) / totalLiquidity) * 100 : 0;
                      return <div key={a.id} style={{ width: `${pct}%`, background: i === 0 ? 'linear-gradient(90deg,#ef4444,#dc2626)' : 'linear-gradient(90deg,#991b1b,#7f1d1d)', height: '100%', transition: 'width 0.6s ease' }} title={`${a.name}: ${formatPaise(a.balance)}`} />;
                    })}
                  </div>
                  <div style={s.liquidityLegend}>
                    {myAccounts.map((a, i) => (
                      <span key={a.id} style={s.legendItem}>
                        <span style={{ ...s.legendDot, background: i === 0 ? '#ef4444' : '#991b1b' }} />
                        {a.name} — {formatPaise(a.balance)}
                      </span>
                    ))}
                  </div>
                </section>

                <section style={s.accountsGrid}>
                  {myAccounts.length === 0 && <EmptyState icon="💳" text="No accounts found." />}
                  {myAccounts.map((a, i) => (
                    <div key={a.id} className="accountFloat card3d" style={{ ...s.accountCard, background: i === 0 ? s.gradientA as any : s.gradientB as any, animationDelay: `${i * 0.5}s` }}>
                      <div style={s.accountTop}>
                        <span style={s.accountLabel}>ACCOUNT {a.id.slice(0, 8).toUpperCase()}…</span>
                        <span style={s.accountDot} />
                      </div>
                      <div style={s.accountName}>{a.name}</div>
                      <div style={s.accountBalance}>{formatPaise(a.balance)}</div>
                      <div style={s.accountChipRow}>
                        <div style={s.accountChip} />
                        <div style={s.accountBrandText}>LEDGER</div>
                      </div>
                    </div>
                  ))}
                </section>
              </div>
            )}

            {activeTab === 'transfer' && (
              <div className="tabPanel">
                <section className="card3d" style={s.card}>
                  <div style={s.sectionTitleRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ ...s.sectionIcon, background: 'rgba(239,68,68,0.18)' }}>💸</span>
                      <h2 style={s.sectionTitleFlat}>New Transfer</h2>
                    </div>
                  </div>
                  <p style={s.subtext}>All transfers are atomic and idempotent — safe to retry, impossible to duplicate.</p>
                  <form onSubmit={openConfirm} style={s.form}>
                    <div style={s.field}><label style={s.label}>From Account</label>
                      <select value={form.fromAccountId} onChange={e => setForm({ ...form, fromAccountId: e.target.value })} required>
                        <option value="">Select your account</option>
                        {myAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </div>
                    <div style={s.field}><label style={s.label}>To Account</label>
                      <select value={form.toAccountId} onChange={e => setForm({ ...form, toAccountId: e.target.value })} required>
                        <option value="">Select recipient</option>
                        {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </div>
                    <div style={s.field}><label style={s.label}>Amount</label>
                      <input style={s.input} placeholder="₹ 0.00" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} required />
                    </div>
                    <div style={s.field}><label style={s.label}>Category (optional)</label>
                      <input style={s.input} placeholder="e.g. Groceries" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} />
                    </div>
                    <div style={s.field}><label style={s.label}>Description (optional)</label>
                      <input style={s.input} placeholder="e.g. Rent payment" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
                    </div>
                    <div style={s.field}><label style={s.label}>Merchant (optional)</label>
                      <input style={s.input} placeholder="e.g. Landlord" value={form.merchant} onChange={e => setForm({ ...form, merchant: e.target.value })} />
                    </div>
                    <button type="submit" style={s.button}>Review Transfer</button>
                  </form>
                  {sameAccountWarning && <div style={s.inlineWarning}>⚠ Cannot transfer to the same account.</div>}
                  {myAccounts.length === 0 && <div style={s.inlineWarning}>⚠ No accounts owned by this session were found.</div>}
                </section>
              </div>
            )}

            {activeTab === 'budgets' && (
              <div className="tabPanel">
                <section className="card3d" style={s.card}>
                  <div style={s.sectionTitleRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ ...s.sectionIcon, background: 'rgba(239,68,68,0.18)' }}>🎯</span>
                      <h2 style={s.sectionTitleFlat}>Smart Budgeting</h2>
                    </div>
                    <span style={s.monthLabel}>{currentMonthLabel()}</span>
                  </div>
                  <p style={s.subtext}>Budgets auto-carry forward each month. Categories are normalized so "Groceries" and "groceries" match the same budget.</p>
                  <form onSubmit={handleBudgetSave} style={{ ...s.form, marginBottom: 24 }}>
                    <div style={s.field}><label style={s.label}>Category</label>
                      <input style={s.input} placeholder="e.g. Groceries" value={budgetForm.category} onChange={e => setBudgetForm({ ...budgetForm, category: e.target.value })} required />
                    </div>
                    <div style={s.field}><label style={s.label}>Monthly Limit</label>
                      <input style={s.input} placeholder="₹ 0.00" value={budgetForm.limit} onChange={e => setBudgetForm({ ...budgetForm, limit: e.target.value })} required />
                    </div>
                    <button type="submit" disabled={savingBudget} style={s.buttonSecondaryAccent}>{savingBudget ? 'Saving…' : 'Set Budget'}</button>
                  </form>
                  {budgets.length === 0 ? <EmptyState icon="🎯" text="No budgets set yet — add one above to start tracking." /> : (
                    <div style={s.budgetGrid}>
                      {budgets.map(b => (
                        <div key={b.id} className="card3d" style={s.budgetCard}>
                          <div style={s.budgetTop}>
                            <span style={s.budgetCategory}>{titleCase(b.category)}</span>
                            <span style={{ ...s.statusPill, color: statusColor(b.status), background: statusBg(b.status) }}>
                              {b.status === 'exceeded' ? 'Over limit' : b.status === 'warning' ? 'Approaching' : 'On track'}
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
                            <span>{Number(BigInt(b.remaining)) >= 0 ? `${formatPaise(b.remaining)} left` : `${formatPaise((-Number(BigInt(b.remaining))).toString())} over`}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'splits' && (
              <div className="tabPanel">
                <section className="card3d" style={s.card}>
                  <div style={s.sectionTitleRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ ...s.sectionIcon, background: 'rgba(239,68,68,0.18)' }}>👥</span>
                      <h2 style={s.sectionTitleFlat}>Bill Splitting</h2>
                    </div>
                  </div>
                  <p style={s.subtext}>Create a group, log shared expenses (equal or custom), and settle up with the minimum number of payments.</p>
                  <form onSubmit={handleCreateGroup} style={{ ...s.form, marginBottom: 20 }}>
                    <div style={s.field}><label style={s.label}>Group Name</label>
                      <input style={s.input} placeholder="e.g. Goa Trip" value={groupForm.name} onChange={e => setGroupForm({ ...groupForm, name: e.target.value })} required />
                    </div>
                    <div style={{ ...s.field, flex: '2 1 260px' }}><label style={s.label}>Members (comma-separated)</label>
                      <input style={s.input} placeholder="e.g. Aditi, Rahul, Meera" value={groupForm.membersText} onChange={e => setGroupForm({ ...groupForm, membersText: e.target.value })} required />
                    </div>
                    <button type="submit" disabled={creatingGroup} style={s.buttonSecondaryAccent}>{creatingGroup ? 'Creating…' : 'Create Group'}</button>
                  </form>
                  {groups.length === 0 ? <EmptyState icon="👥" text="No groups yet — create one above to start splitting bills." /> : (
                    <div style={s.groupPills}>
                      {groups.map(g => (
                        <div key={g.id} onClick={() => setSelectedGroupId(g.id === selectedGroupId ? null : g.id)}
                          style={{ ...s.groupPill, cursor: 'pointer', ...(g.id === selectedGroupId ? s.groupPillActive : {}) }}>
                          {g.name} <span style={s.groupPillCount}>{g.members.length} members</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {groupDetail && (
                    <div style={s.groupDetailBox}>
                      <div style={s.groupDetailHeader}>
                        <h3 style={s.groupDetailTitle}>{groupDetail.group.name}</h3>
                        <span style={s.groupMembersList}>{groupDetail.members.map(m => m.name).join(' · ')}</span>
                      </div>
                      <div style={s.balanceGrid}>
                        {groupDetail.balances.map(b => {
                          const bal = BigInt(b.balance);
                          const isPositive = bal > 0n; const isZero = bal === 0n;
                          return (
                            <div key={b.memberId} style={s.balanceCard}>
                              <div style={s.balanceName}>{b.name}</div>
                              <div style={{ ...s.balanceAmount, color: isZero ? '#a1a1aa' : isPositive ? '#4ade80' : '#f87171' }}>
                                {isZero ? 'Settled up' : isPositive ? `is owed ${formatPaise(bal.toString())}` : `owes ${formatPaise((-bal).toString())}`}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <h4 style={s.subSectionTitle}>Add Expense</h4>
                      <form onSubmit={handleAddExpense} style={{ ...s.form, marginBottom: 12 }}>
                        <div style={{ ...s.field, flex: '2 1 200px' }}><label style={s.label}>Description</label>
                          <input style={s.input} placeholder="e.g. Dinner at Beach Shack" value={expenseForm.description} onChange={e => setExpenseForm({ ...expenseForm, description: e.target.value })} required />
                        </div>
                        <div style={s.field}><label style={s.label}>Amount</label>
                          <input style={s.input} placeholder="₹ 0.00" value={expenseForm.amount} onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })} required />
                        </div>
                        <div style={s.field}><label style={s.label}>Paid By</label>
                          <select value={expenseForm.paidBy} onChange={e => setExpenseForm({ ...expenseForm, paidBy: e.target.value })} required>
                            <option value="">Select member</option>
                            {groupDetail.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                          </select>
                        </div>
                        <div style={s.field}><label style={s.label}>Split Type</label>
                          <select value={expenseForm.splitType} onChange={e => setExpenseForm({ ...expenseForm, splitType: e.target.value as 'equal' | 'custom' })}>
                            <option value="equal">Equal</option><option value="custom">Custom</option>
                          </select>
                        </div>
                        <button type="submit" disabled={addingExpense} style={s.button}>{addingExpense ? 'Adding…' : 'Add Expense'}</button>
                      </form>
                      {expenseForm.splitType === 'custom' && (
                        <div style={s.customSplitBox}>
                          <div style={s.subtext}>Enter each member's exact share (must sum to the total amount):</div>
                          <div style={s.customSplitGrid}>
                            {groupDetail.members.map(m => (
                              <div key={m.id} style={s.field}><label style={s.label}>{m.name}</label>
                                <input style={s.input} placeholder="₹ 0.00" value={expenseForm.customSplits[m.id] || ''}
                                  onChange={e => setExpenseForm({ ...expenseForm, customSplits: { ...expenseForm.customSplits, [m.id]: e.target.value } })} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      <h4 style={s.subSectionTitle}>Expenses</h4>
                      {groupDetail.expenses.length === 0 ? <EmptyState icon="🧾" text="No expenses logged yet." /> : (
                        <div style={s.list}>
                          {groupDetail.expenses.map(exp => (
                            <div key={exp.id} className="row" style={s.row}>
                              <div style={s.rowLeft}>
                                <div style={s.rowIcon}>🧾</div>
                                <div>
                                  <div style={s.rowFlow}>{exp.description}<span style={s.categoryTag}>{exp.split_type}</span></div>
                                  <div style={s.rowDate}>Paid by {memberName(exp.paid_by)} · {new Date(exp.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div>
                                </div>
                              </div>
                              <div style={s.rowRight}><div style={s.rowAmount}>{formatPaise(exp.amount)}</div></div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div style={s.settleHeaderRow}>
                        <h4 style={s.subSectionTitle}>Settlements</h4>
                        <button onClick={handleSettleUp} disabled={settling} style={s.buttonSecondaryAccent}>{settling ? 'Calculating…' : 'Settle Up'}</button>
                      </div>
                      <p style={s.subtext}>Generates the minimum number of payments needed to clear all balances.</p>
                      {groupDetail.settlements.length === 0 ? <EmptyState icon="🤝" text='No settlements generated yet — click "Settle Up" above.' /> : (
                        <div style={s.list}>
                          {groupDetail.settlements.map(st => (
                            <div key={st.id} className="row" style={s.row}>
                              <div style={s.rowLeft}>
                                <div style={s.rowIcon}>→</div>
                                <div>
                                  <div style={s.rowFlow}>{memberName(st.from_member_id)} pays {memberName(st.to_member_id)}</div>
                                  <div style={s.rowDate}>{st.settled_at ? `Settled ${new Date(st.settled_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Not yet settled'}</div>
                                </div>
                              </div>
                              <div style={s.rowRight}>
                                <div style={s.rowAmount}>{formatPaise(st.amount)}</div>
                                <button onClick={() => toggleSettlementStatus(st)}
                                  style={{ ...s.settlementToggle, color: st.status === 'paid' ? '#4ade80' : '#fbbf24', background: st.status === 'paid' ? 'rgba(74,222,128,0.15)' : 'rgba(251,191,36,0.15)' }}>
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
              </div>
            )}

            {activeTab === 'imports' && (
              <div className="tabPanel">
                <section className="card3d" style={s.card}>
                  <div style={s.sectionTitleRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ ...s.sectionIcon, background: 'rgba(239,68,68,0.18)' }}>📊</span>
                      <h2 style={s.sectionTitleFlat}>Import & Analytics</h2>
                    </div>
                  </div>
                  <p style={s.subtext}>Upload a bank statement (CSV or PDF) to auto-categorize transactions, visualize spending, and spot recurring expenses.</p>
                  <div style={s.uploadRow}>
                    <label className="uploadLabel" style={s.uploadButton}>{uploadingFile ? 'Uploading…' : '📊 Upload CSV'}
                      <input type="file" accept=".csv" style={{ display: 'none' }} disabled={uploadingFile} onChange={e => handleFileUpload(e, 'csv')} />
                    </label>
                    <label className="uploadLabel" style={s.uploadButton}>{uploadingFile ? 'Uploading…' : '📄 Upload PDF'}
                      <input type="file" accept=".pdf" style={{ display: 'none' }} disabled={uploadingFile} onChange={e => handleFileUpload(e, 'pdf')} />
                    </label>
                    <button onClick={runRecurringDetection} disabled={detectingRecurring} style={s.buttonSecondaryAccent}>{detectingRecurring ? 'Scanning…' : '🔁 Detect Recurring'}</button>
                  </div>
                  {analytics && pieData.length > 0 && (
                    <div style={s.analyticsGrid}>
                      <div className="card3d" style={s.chartBox}>
                        <div style={s.subSectionTitle}>Spending by Category</div>
                        <ResponsiveContainer width="100%" height={240}>
                          <PieChart>
                            <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={(entry: any) => entry.name}>
                              {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                            </Pie>
                            <Tooltip formatter={(v: number) => formatPaise(Math.round(v * 100))} contentStyle={{ background: '#161616', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#f5f5f7' }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="card3d" style={s.chartBox}>
                        <div style={s.subSectionTitle}>Spending by Month ({barData.length} month{barData.length === 1 ? '' : 's'})</div>
                        <ResponsiveContainer width="100%" height={240}>
                          <BarChart data={barData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                            <XAxis dataKey="month" stroke="#a1a1aa" fontSize={11} />
                            <YAxis stroke="#a1a1aa" fontSize={11} />
                            <Tooltip formatter={(v: number) => formatPaise(Math.round(v * 100))} contentStyle={{ background: '#161616', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#f5f5f7' }} />
                            <Bar dataKey="total" fill="#ef4444" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                  <h4 style={s.subSectionTitle}>Recurring Expenses</h4>
                  {recurringList.length === 0 ? <EmptyState icon="🔁" text='No recurring expenses detected yet — click "Detect Recurring" above.' /> : (
                    <>
                      <div style={s.recurringTable}>
                        <div style={s.recurringHeaderRow}><span>Merchant</span><span>Category</span><span>Amount</span><span>Last Seen</span></div>
                        {recurringPageItems.map(r => (
                          <div key={r.id} style={s.recurringDataRow}>
                            <span style={s.recurringMerchant}>{r.merchant || 'Unknown'}</span>
                            <span><span style={s.categoryTag}>{titleCase(r.category)}</span></span>
                            <span style={s.recurringAmount}>{formatPaise(r.amount)}</span>
                            <span style={s.recurringDate}>{r.transaction_date ? new Date(r.transaction_date).toLocaleDateString('en-IN') : '—'}</span>
                          </div>
                        ))}
                      </div>
                      <div style={s.paginationRow}>
                        <button onClick={() => setRecurringPage(p => Math.max(0, p - 1))} disabled={safeRecurringPage === 0} style={s.buttonSecondary}>Prev</button>
                        <span style={s.paginationLabel}>Page {safeRecurringPage + 1} of {recurringTotalPages}</span>
                        <button onClick={() => setRecurringPage(p => Math.min(recurringTotalPages - 1, p + 1))} disabled={safeRecurringPage >= recurringTotalPages - 1} style={s.buttonSecondary}>Next</button>
                      </div>
                    </>
                  )}
                  <h4 style={s.subSectionTitle}>Imported Transactions</h4>
                  {importedTxns.length === 0 ? <EmptyState icon="📥" text="No imports yet — upload a CSV or PDF statement above." /> : (
                    <div style={s.list}>
                      {importedTxns.map(t => (
                        <div key={t.id} className="row" style={s.row}>
                          <div style={s.rowLeft}>
                            <div style={s.rowIcon}>{t.source_type === 'pdf' ? '📄' : '📊'}</div>
                            <div>
                              <div style={s.rowFlow}>{t.merchant || t.description || 'Unknown'}{t.is_recurring && <span style={s.recurringTag}>Recurring</span>}</div>
                              <div style={s.rowDate}>{t.transaction_date ? new Date(t.transaction_date).toLocaleDateString('en-IN') : 'No date'}</div>
                            </div>
                          </div>
                          <div style={s.rowRight}>
                            <div style={s.rowAmount}>{formatPaise(t.amount)}</div>
                            <select value={t.category || 'uncategorized'} onChange={e => updateImportCategory(t.id, e.target.value)}>
                              {CATEGORY_OPTIONS.map(c => <option key={c} value={c}>{titleCase(c)}</option>)}
                            </select>
                            <button onClick={() => deleteImport(t.id)} style={s.editButton}>Delete</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'history' && (
              <div className="tabPanel">
                <section className="card3d" style={s.card}>
                  <div style={s.sectionTitleRow}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ ...s.sectionIcon, background: 'rgba(239,68,68,0.18)' }}>🔍</span>
                      <h2 style={s.sectionTitleFlat}>Transaction History</h2>
                    </div>
                    <button onClick={exportCsv} style={s.buttonSecondaryAccent}>Export CSV</button>
                  </div>
                  <p style={s.subtext}>Search by description or merchant, filter by date, category, amount, or account.</p>
                  <div style={s.filterGrid}>
                    <div style={s.field}><label style={s.label}>Search</label><input style={s.input} placeholder="Description or merchant" value={txnFilters.search} onChange={e => setTxnFilters({ ...txnFilters, search: e.target.value })} /></div>
                    <div style={s.field}><label style={s.label}>Category</label><input style={s.input} placeholder="e.g. Groceries" value={txnFilters.category} onChange={e => setTxnFilters({ ...txnFilters, category: e.target.value })} /></div>
                    <div style={s.field}><label style={s.label}>Account</label>
                      <select value={txnFilters.accountId} onChange={e => setTxnFilters({ ...txnFilters, accountId: e.target.value })}>
                        <option value="">Any</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </div>
                    <div style={s.field}><label style={s.label}>From Date</label><input type="date" style={s.input} value={txnFilters.fromDate} onChange={e => setTxnFilters({ ...txnFilters, fromDate: e.target.value })} /></div>
                    <div style={s.field}><label style={s.label}>To Date</label><input type="date" style={s.input} value={txnFilters.toDate} onChange={e => setTxnFilters({ ...txnFilters, toDate: e.target.value })} /></div>
                    <div style={s.field}><label style={s.label}>Min Amount</label><input style={s.input} placeholder="₹ 0.00" value={txnFilters.minAmount} onChange={e => setTxnFilters({ ...txnFilters, minAmount: e.target.value })} /></div>
                    <div style={s.field}><label style={s.label}>Max Amount</label><input style={s.input} placeholder="₹ 0.00" value={txnFilters.maxAmount} onChange={e => setTxnFilters({ ...txnFilters, maxAmount: e.target.value })} /></div>
                  </div>
                  <div style={s.filterActions}>
                    <button onClick={clearFilters} style={s.buttonSecondary}>Clear</button>
                    <button onClick={applyFilters} style={s.button}>Apply Filters</button>
                  </div>
                  {transactions.length === 0 ? <EmptyState icon="🔍" text="No transactions match these filters." /> : (
                    <div style={s.list}>
                      {transactions.map(t => (
                        <div key={t.id} className="row" style={s.row}>
                          {editingTxnId === t.id ? (
                            <div style={s.editRow}>
                              <input style={s.input} placeholder="Category" value={editForm.category} onChange={e => setEditForm({ ...editForm, category: e.target.value })} />
                              <input style={s.input} placeholder="Description" value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })} />
                              <input style={s.input} placeholder="Merchant" value={editForm.merchant} onChange={e => setEditForm({ ...editForm, merchant: e.target.value })} />
                              <div style={{ display: 'flex', gap: 8 }}>
                                <button onClick={() => saveEditTxn(t.id)} disabled={savingEdit} style={s.button}>{savingEdit ? 'Saving…' : 'Save'}</button>
                                <button onClick={() => setEditingTxnId(null)} style={s.buttonSecondary}>Cancel</button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div style={s.rowLeft}>
                                <div style={s.rowIcon}>↔</div>
                                <div>
                                  <div style={s.rowFlow}>
                                    <span style={s.txnIdBadge}>TXN #{t.id}</span>
                                    {accountName(t.from_account_id)} → {accountName(t.to_account_id)}
                                    {t.category && <span style={s.categoryTag}>{titleCase(t.category)}</span>}
                                  </div>
                                  {(t.description || t.merchant) && <div style={s.rowMeta}>{t.description}{t.description && t.merchant ? ' · ' : ''}{t.merchant}</div>}
                                  <div style={s.rowDate}>{new Date(t.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div>
                                </div>
                              </div>
                              <div style={s.rowRight}>
                                <div style={s.rowAmount}>{formatPaise(t.amount)}</div>
                                <span style={s.statusBadge}>{t.status}</span>
                                <button onClick={() => startEditTxn(t)} style={s.editButton}>Edit</button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </div>

      {showConfirm && fromAccount && (
        <div style={s.modalOverlay} onClick={() => !submitting && setShowConfirm(false)}>
          <div style={s.modal} onClick={e => e.stopPropagation()}>
            <h3 style={s.modalTitle}>Confirm Transfer</h3>
            <div style={s.modalRow}><span style={s.modalLabel}>From</span><span style={s.modalValue}>{fromAccount.name}</span></div>
            <div style={s.modalRow}><span style={s.modalLabel}>To</span><span style={s.modalValue}>{toAccount ? toAccount.name : 'Unknown'}</span></div>
            <div style={s.modalRow}><span style={s.modalLabel}>Amount</span><span style={s.modalValue}>{paiseAmount ? formatPaise(paiseAmount) : '—'}</span></div>
            {form.category && <div style={s.modalRow}><span style={s.modalLabel}>Category</span><span style={s.modalValue}>{titleCase(form.category)}</span></div>}
            {form.description && <div style={s.modalRow}><span style={s.modalLabel}>Description</span><span style={s.modalValue}>{form.description}</span></div>}
            {form.merchant && <div style={s.modalRow}><span style={s.modalLabel}>Merchant</span><span style={s.modalValue}>{form.merchant}</span></div>}
            <div style={s.modalDivider} />
            <div style={s.modalRow}><span style={s.modalLabel}>Balance before</span><span style={s.modalValue}>{formatPaise(fromAccount.balance)}</span></div>
            <div style={s.modalRow}><span style={s.modalLabel}>Balance after</span>
              <span style={{ ...s.modalValue, color: '#4ade80', fontWeight: 700 }}>{paiseAmount ? formatPaise((Number(BigInt(fromAccount.balance)) - paiseAmount)) : '—'}</span>
            </div>
            <div style={s.modalActions}>
              <button style={s.buttonSecondary} onClick={() => setShowConfirm(false)} disabled={submitting}>Cancel</button>
              <button style={s.button} onClick={confirmTransfer} disabled={submitting}>{submitting ? 'Processing…' : 'Confirm & Send'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#0a0a0a', color: '#f2f2f5', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", padding: '32px 20px 80px', position: 'relative', overflow: 'hidden' },
  bgOrb: { position: 'absolute', width: '50vw', height: '50vw', borderRadius: '50%', pointerEvents: 'none', filter: 'blur(60px)', zIndex: 0 },
  container: { maxWidth: 1080, margin: '0 auto', position: 'relative', zIndex: 1 },
  header: { maxWidth: 1080, margin: '0 auto 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingBottom: 20, borderBottom: '1px solid rgba(255,255,255,0.06)', position: 'relative', zIndex: 1 },
  logo: { display: 'flex', alignItems: 'center', gap: 12 },
  logoIcon: { width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#ef4444,#dc2626)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18, color: '#fff', boxShadow: '0 4px 14px rgba(220,38,38,0.4)' },
  brand: { fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1 },
  brandSub: { fontSize: 11, color: '#71717a', marginTop: 2 },
  headerRight: { display: 'flex', alignItems: 'center', gap: 10 },
  liveDot: { width: 7, height: 7, borderRadius: '50%', background: '#4ade80', boxShadow: '0 0 8px #4ade80' },
  badge: { fontSize: 12, color: '#a1a1aa', border: '1px solid rgba(255,255,255,0.1)', padding: '6px 14px', borderRadius: 999, fontWeight: 500 },

  tabBar: { maxWidth: 1080, margin: '0 auto 28px', display: 'flex', gap: 6, flexWrap: 'wrap', padding: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, backdropFilter: 'blur(20px)', position: 'relative', zIndex: 5 },
  tabButton: { flex: '1 1 140px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'transparent', color: '#a1a1aa', border: 'none', padding: '12px 14px', borderRadius: 12, fontSize: 13.5, fontWeight: 600, cursor: 'pointer' },
  tabButtonActive: { background: 'linear-gradient(135deg,rgba(239,68,68,0.25),rgba(220,38,38,0.15))', color: '#fff', boxShadow: '0 6px 20px rgba(220,38,38,0.35), 0 0 0 1px rgba(239,68,68,0.35) inset' },
  tabIcon: { fontSize: 16 },

  alertError: { background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14 },
  alertSuccess: { background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', color: '#86efac', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14 },
  notifyBanner: { background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)', color: '#fde68a', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 13 },
  loading: { textAlign: 'center', padding: '80px 0', color: '#71717a' },

  sectionTitleRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 },
  sectionIcon: { width: 34, height: 34, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 },
  sectionTitleFlat: { fontSize: 17, fontWeight: 700, margin: 0 },

  statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12, marginBottom: 24 },
  statCard: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: '18px 18px 16px' },
  statIconRow: { marginBottom: 10 },
  statIcon: { width: 32, height: 32, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 },
  statLabel: { fontSize: 11, color: '#a1a1aa', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' },
  statValue: { fontSize: 21, fontWeight: 800 },

  liquidityCard: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: 20, marginBottom: 24 },
  liquidityTop: { display: 'flex', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitleSmall: { fontSize: 13, fontWeight: 700, color: '#d4d4d8' },
  liquidityTotal: { fontSize: 13, fontWeight: 700, color: '#fca5a5' },
  liquidityBar: { display: 'flex', width: '100%', height: 10, borderRadius: 999, overflow: 'hidden', background: 'rgba(255,255,255,0.06)', marginBottom: 12 },
  liquidityLegend: { display: 'flex', gap: 16, flexWrap: 'wrap' },
  legendItem: { fontSize: 12, color: '#a1a1aa', display: 'flex', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: '50%' },

  accountsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 20 },
  gradientA: 'linear-gradient(135deg,#7f1d1d 0%,#450a0a 100%)',
  gradientB: 'linear-gradient(135deg,#dc2626 0%,#991b1b 100%)',
  accountCard: { borderRadius: 20, padding: 24, position: 'relative', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 20px 40px rgba(0,0,0,0.4)', minHeight: 200 },
  accountTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  accountLabel: { fontSize: 10, color: 'rgba(255,255,255,0.6)', letterSpacing: '0.08em', fontFamily: 'monospace' },
  accountDot: { width: 8, height: 8, borderRadius: '50%', background: '#4ade80', boxShadow: '0 0 6px #4ade80' },
  accountName: { fontSize: 15, fontWeight: 600, marginBottom: 10, opacity: 0.9, letterSpacing: '0.02em', color: '#fff' },
  accountBalance: { fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 20, color: '#fff' },
  accountChipRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' },
  accountChip: { width: 36, height: 26, borderRadius: 5, background: 'linear-gradient(135deg,#fde68a,#fbbf24)' },
  accountBrandText: { fontSize: 12, fontWeight: 800, letterSpacing: 1, fontStyle: 'italic', color: 'rgba(255,255,255,0.75)' },

  card: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 20, padding: 28, marginBottom: 24, backdropFilter: 'blur(12px)' },
  subSectionTitle: { fontSize: 14, fontWeight: 700, marginTop: 24, marginBottom: 12 },
  subtext: { fontSize: 13, color: '#a1a1aa', marginTop: 0, marginBottom: 20, lineHeight: 1.5 },
  monthLabel: { fontSize: 12, color: '#ef4444', fontWeight: 700, background: 'rgba(239,68,68,0.12)', padding: '5px 12px', borderRadius: 999 },

  form: { display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' },
  field: { display: 'flex', flexDirection: 'column', gap: 7, flex: '1 1 150px' },
  label: { fontSize: 12, color: '#a1a1aa', fontWeight: 500 },
  input: { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, padding: '12px 14px', color: '#f5f5f7', fontSize: 14, outline: 'none', transition: 'all 0.15s ease' },
  button: { background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', border: 'none', borderRadius: 12, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', height: 46, transition: 'all 0.15s ease', boxShadow: '0 4px 14px rgba(220,38,38,0.35)' },
  buttonSecondary: { background: 'rgba(255,255,255,0.06)', color: '#e4e4e7', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', height: 46 },
  buttonSecondaryAccent: { background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', height: 46 },
  inlineWarning: { marginTop: 12, fontSize: 13, color: '#fca5a5' },

  emptyState: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '36px 20px', border: '1px dashed rgba(255,255,255,0.12)', borderRadius: 14, background: 'rgba(255,255,255,0.015)' },
  emptyStateIcon: { fontSize: 26, opacity: 0.75 },
  emptyStateText: { fontSize: 13, color: '#8b8b96', textAlign: 'center' },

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

  categoryTag: { marginLeft: 10, fontSize: 11, color: '#fca5a5', background: 'rgba(239,68,68,0.12)', padding: '2px 8px', borderRadius: 6 },
  txnIdBadge: { fontSize: 11, color: '#71717a', background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 6, marginRight: 10 },
  list: { display: 'flex', flexDirection: 'column', gap: 8 },
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 14, padding: '14px 18px', transition: 'background 0.15s ease, border-color 0.15s ease' },
  rowLeft: { display: 'flex', alignItems: 'center', gap: 14 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, background: 'rgba(239,68,68,0.15)', color: '#fca5a5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 },
  rowFlow: { fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', flexWrap: 'wrap' },
  rowDate: { fontSize: 12, color: '#71717a', marginTop: 4 },
  rowMeta: { fontSize: 12, color: '#a1a1aa', marginTop: 2 },
  rowRight: { textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 },
  rowAmount: { fontSize: 15, fontWeight: 700 },
  statusBadge: { display: 'inline-block', marginTop: 4, background: 'rgba(34,197,94,0.15)', color: '#4ade80', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 6, textTransform: 'capitalize' },

  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 20 },
  modal: { background: '#161616', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 20, padding: 28, width: '100%', maxWidth: 400 },
  modalTitle: { fontSize: 17, fontWeight: 700, marginTop: 0, marginBottom: 20 },
  modalRow: { display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '8px 0' },
  modalLabel: { color: '#a1a1aa' },
  modalValue: { fontWeight: 600 },
  modalDivider: { height: 1, background: 'rgba(255,255,255,0.08)', margin: '12px 0' },
  modalActions: { display: 'flex', gap: 10, marginTop: 24 },

  groupPills: { display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 8 },
  groupPill: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 999, padding: '8px 16px', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 },
  groupPillActive: { background: 'rgba(239,68,68,0.2)', border: '1px solid rgba(239,68,68,0.5)', color: '#fca5a5' },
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

  filterGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 14, marginBottom: 16 },
  filterActions: { display: 'flex', gap: 10, justifyContent: 'flex-end', paddingBottom: 20, marginBottom: 20, borderBottom: '1px solid rgba(255,255,255,0.08)' },
  editRow: { display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', width: '100%' },
  editButton: { background: 'rgba(255,255,255,0.06)', color: '#fca5a5', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, padding: '4px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer', height: 'auto' },

  uploadRow: { display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 },
  uploadButton: { background: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, padding: '13px 22px', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', transition: 'all 0.15s ease' },
  analyticsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 20, marginBottom: 24 },
  chartBox: { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 16, padding: 16 },

  recurringTag: { marginLeft: 10, fontSize: 11, color: '#fbbf24', background: 'rgba(251,191,36,0.12)', padding: '2px 8px', borderRadius: 6 },
  recurringTable: { display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 },
  recurringHeaderRow: { display: 'grid', gridTemplateColumns: '2fr 1.2fr 1fr 1fr', padding: '4px 14px', fontSize: 11, color: '#71717a', textTransform: 'uppercase', letterSpacing: '0.04em' },
  recurringDataRow: { display: 'grid', gridTemplateColumns: '2fr 1.2fr 1fr 1fr', alignItems: 'center', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, padding: '12px 14px', fontSize: 13 },
  recurringMerchant: { fontWeight: 600 },
  recurringAmount: { fontWeight: 700 },
  recurringDate: { color: '#a1a1aa', fontSize: 12 },
  paginationRow: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 4, marginBottom: 24 },
  paginationLabel: { fontSize: 12, color: '#a1a1aa' },
};

export default Dashboard;
