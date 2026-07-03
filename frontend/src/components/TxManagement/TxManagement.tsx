import { useMemo, useState } from "react";
import type {
  ManagedTransaction,
  TxCategory,
  TxFilters,
} from "../../types/txmgmt";
import { CATEGORIES, EMPTY_FILTERS } from "../../types/txmgmt";
import {
  applyFilters,
  downloadCSV,
  formatMinor,
  parseMajorToMinor,
  toCSV,
} from "../../lib/txmgmtEngine";
import { useTxManagement } from "../../hooks/useTxManagement";
import "./TxManagement.css";

function formatDatePieces(iso: string): { day: string; month: string; year: string } {
  const d = new Date(iso + "T00:00:00");
  return {
    day: d.getDate().toString().padStart(2, "0"),
    month: d.toLocaleString(undefined, { month: "short" }),
    year: d.getFullYear().toString(),
  };
}

interface EditDraft {
  merchant: string;
  description: string;
  category: TxCategory;
  accountId: string;
  amount: string; // major units, signed
  date: string;
}

export default function TxManagement() {
  const {
    accounts,
    accountsById,
    transactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    recategorize,
    resetAll,
  } = useTxManagement();

  const [filters, setFilters] = useState<TxFilters>(EMPTY_FILTERS);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const filtered = useMemo(
    () => applyFilters(transactions, filters),
    [transactions, filters]
  );

  const sorted = useMemo(
    () =>
      [...filtered].sort((a, b) =>
        a.date === b.date
          ? b.createdAt.localeCompare(a.createdAt)
          : b.date.localeCompare(a.date)
      ),
    [filtered]
  );

  const totalMinor = useMemo(
    () => filtered.reduce((sum, t) => sum + t.amountMinor, 0),
    [filtered]
  );

  function updateFilter<K extends keyof TxFilters>(k: K, v: TxFilters[K]) {
    setFilters((f) => ({ ...f, [k]: v }));
  }

  function beginEdit(t: ManagedTransaction) {
    setEditingId(t.id);
    setDraft({
      merchant: t.merchant,
      description: t.description,
      category: t.category,
      accountId: t.accountId,
      amount: (t.amountMinor / 100).toFixed(2),
      date: t.date,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(null);
  }

  function saveEdit(id: string) {
    if (!draft) return;
    const minor = parseMajorToMinor(draft.amount);
    if (minor === null) return;
    updateTransaction(id, {
      merchant: draft.merchant.trim() || "Unknown",
      description: draft.description.trim(),
      category: draft.category,
      accountId: draft.accountId,
      amountMinor: minor,
      date: draft.date,
    });
    cancelEdit();
  }

  function handleExport() {
    const csv = toCSV(sorted, accountsById);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCSV(`transactions-${stamp}.csv`, csv);
  }

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const minor = parseMajorToMinor(String(form.get("amount") ?? ""));
    if (minor === null) return;
    addTransaction({
      accountId: String(form.get("accountId")),
      merchant: String(form.get("merchant") || "Unknown").trim(),
      description: String(form.get("description") || "").trim(),
      category: form.get("category") as TxCategory,
      amountMinor: minor,
      currency: "USD",
      date: String(form.get("date")),
    });
    e.currentTarget.reset();
    setShowAdd(false);
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="ledger">
      <header className="ledger__letterhead">
        <div>
          <div className="ledger__mark">
            <div className="ledger__mark-glyph">L</div>
            <div>
              <div className="ledger__wordmark">Ledger &amp; Co.</div>
              <div className="ledger__tagline">Transaction Management</div>
            </div>
          </div>
        </div>
        <div className="ledger__totals">
          <div className="ledger__totals-label">Filtered Net</div>
          <div className="ledger__totals-value">
            {formatMinor(totalMinor, "USD")}
          </div>
        </div>
      </header>

      <section className="panel">
        <h2 className="panel__title">Search &amp; Filters</h2>
        <p className="panel__subtitle">
          Search by description or merchant. Narrow by date, category, amount,
          or account.
        </p>

        <div className="txmgmt__toolbar">
          <div className="field">
            <label className="field__label">Search</label>
            <input
              type="text"
              placeholder="Merchant or description…"
              value={filters.search}
              onChange={(e) => updateFilter("search", e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label">Account</label>
            <select
              value={filters.accountId}
              onChange={(e) => updateFilter("accountId", e.target.value)}
            >
              <option value="all">All accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label">Category</label>
            <select
              value={filters.category}
              onChange={(e) =>
                updateFilter("category", e.target.value as TxFilters["category"])
              }
            >
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field__label">Min amount</label>
            <input
              type="number"
              step="0.01"
              placeholder="0.00"
              value={filters.amountMin}
              onChange={(e) => updateFilter("amountMin", e.target.value)}
            />
          </div>
        </div>

        <div className="txmgmt__toolbar--row2">
          <div className="field">
            <label className="field__label">Date from</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => updateFilter("dateFrom", e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label">Date to</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => updateFilter("dateTo", e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label">Max amount</label>
            <input
              type="number"
              step="0.01"
              placeholder="0.00"
              value={filters.amountMax}
              onChange={(e) => updateFilter("amountMax", e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label">&nbsp;</label>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setFilters(EMPTY_FILTERS)}
            >
              Reset filters
            </button>
          </div>
          <button type="button" className="btn" onClick={handleExport}>
            Export CSV
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setShowAdd((v) => !v)}
          >
            {showAdd ? "Close" : "New entry"}
          </button>
        </div>
      </section>

      {showAdd && (
        <section className="panel">
          <h2 className="panel__title">New Transaction</h2>
          <p className="panel__subtitle">
            Positive amount = income, negative = expense.
          </p>
          <form onSubmit={handleAdd} className="edit-grid">
            <div className="field">
              <label className="field__label">Date</label>
              <input type="date" name="date" defaultValue={today} required />
            </div>
            <div className="field">
              <label className="field__label">Merchant</label>
              <input name="merchant" placeholder="Acme Co." required />
            </div>
            <div className="field" style={{ gridColumn: "span 2" }}>
              <label className="field__label">Description</label>
              <input name="description" placeholder="Notes…" />
            </div>
            <div className="field">
              <label className="field__label">Category</label>
              <select name="category" defaultValue="other" required>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field__label">Account</label>
              <select
                name="accountId"
                defaultValue={accounts[0]?.id}
                required
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field__label">Amount</label>
              <input
                name="amount"
                type="number"
                step="0.01"
                placeholder="-12.34"
                required
              />
            </div>
            <div
              className="edit-actions"
              style={{ gridColumn: "1 / -1" }}
            >
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setShowAdd(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn--primary">
                Save entry
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
          }}
        >
          <div>
            <h2 className="panel__title">History</h2>
            <p className="panel__subtitle">
              Persisted locally under <code>txmgmt:v1</code>.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={resetAll}
            title="Reset demo data"
          >
            Reset demo
          </button>
        </div>

        <div className="txmgmt__count">
          {sorted.length} of {transactions.length} entries
        </div>

        <ul className="tape" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {sorted.length === 0 && (
            <li className="tape__empty">
              No transactions match the current filters.
            </li>
          )}
          {sorted.map((t) => {
            const isEditing = editingId === t.id;
            const account = accountsById[t.accountId];
            const { day, month, year } = formatDatePieces(t.date);
            if (isEditing && draft) {
              return (
                <li key={t.id} className="tx-row tx-row--editing">
                  <div className="edit-grid">
                    <div className="field">
                      <label className="field__label">Date</label>
                      <input
                        type="date"
                        value={draft.date}
                        onChange={(e) =>
                          setDraft({ ...draft, date: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label className="field__label">Merchant</label>
                      <input
                        value={draft.merchant}
                        onChange={(e) =>
                          setDraft({ ...draft, merchant: e.target.value })
                        }
                      />
                    </div>
                    <div className="field" style={{ gridColumn: "span 2" }}>
                      <label className="field__label">Description</label>
                      <input
                        value={draft.description}
                        onChange={(e) =>
                          setDraft({ ...draft, description: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label className="field__label">Category</label>
                      <select
                        value={draft.category}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            category: e.target.value as TxCategory,
                          })
                        }
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label className="field__label">Account</label>
                      <select
                        value={draft.accountId}
                        onChange={(e) =>
                          setDraft({ ...draft, accountId: e.target.value })
                        }
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label className="field__label">Amount</label>
                      <input
                        type="number"
                        step="0.01"
                        value={draft.amount}
                        onChange={(e) =>
                          setDraft({ ...draft, amount: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="edit-actions">
                    <button
                      className="btn btn--danger"
                      onClick={() => {
                        deleteTransaction(t.id);
                        cancelEdit();
                      }}
                    >
                      Delete
                    </button>
                    <button className="btn btn--ghost" onClick={cancelEdit}>
                      Cancel
                    </button>
                    <button
                      className="btn btn--primary"
                      onClick={() => saveEdit(t.id)}
                    >
                      Save
                    </button>
                  </div>
                </li>
              );
            }
            return (
              <li key={t.id} className="tx-row">
                <div className="tx-row__date">
                  <strong>{day}</strong>
                  {month}
                  <div>{year}</div>
                </div>
                <div className="tx-row__body">
                  <div className="tx-row__merchant">{t.merchant}</div>
                  {t.description && (
                    <div className="tx-row__desc">{t.description}</div>
                  )}
                  <div className="tx-row__meta">
                    <span className="chip chip--account">
                      {account?.name ?? "—"}
                    </span>
                    <select
                      className="chip chip--category"
                      value={t.category}
                      onChange={(e) =>
                        recategorize(t.id, e.target.value as TxCategory)
                      }
                      title="Recategorize"
                      style={{
                        appearance: "none",
                        cursor: "pointer",
                        border: "1px solid rgba(198, 161, 91, 0.4)",
                      }}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <span className="chip">#{t.id.slice(-6)}</span>
                  </div>
                </div>
                <div className="tx-row__right">
                  <div
                    className={`tx-row__amount ${
                      t.amountMinor >= 0
                        ? "tx-row__amount--pos"
                        : "tx-row__amount--neg"
                    }`}
                  >
                    {formatMinor(t.amountMinor, t.currency)}
                  </div>
                  <div className="tx-row__actions">
                    <button
                      className="icon-btn"
                      onClick={() => beginEdit(t)}
                      title="Edit"
                    >
                      Edit
                    </button>
                    <button
                      className="icon-btn icon-btn--danger"
                      onClick={() => deleteTransaction(t.id)}
                      title="Delete"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
