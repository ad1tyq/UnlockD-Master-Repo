import { useMemo, useState } from "react";
import type { BudgetCategory, Notice } from "../../types/budget";
import { formatMinor } from "../../lib/ledgerEngine";
import {
  daysRemainingInPeriod,
  periodLabel,
  statusFor,
  utilization,
} from "../../lib/budgetEngine";
import { useBudgets } from "../../hooks/useBudgets";
import "./Budgets.css";

const ACCENTS = ["#c6a15b", "#3fa383", "#5c8fc1", "#b06fb0", "#c1573d"];

function accentFor(category: BudgetCategory): string {
  return ACCENTS[category.accentIndex % ACCENTS.length];
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const s = Math.max(0, Math.round(diffMs / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}

const NOTICE_GLYPH: Record<Notice["type"], string> = {
  approaching: "!",
  exceeded: "\u2715",
  reset: "\u21bb",
};

function NoticeRow({ notice }: { notice: Notice }) {
  return (
    <li className="notice">
      <span className={`notice__icon notice__icon--${notice.type}`} aria-hidden="true">
        {NOTICE_GLYPH[notice.type]}
      </span>
      <div className="notice__body">
        <div className="notice__message">{notice.message}</div>
        <div className="notice__meta">{timeAgo(notice.createdAt)}</div>
      </div>
    </li>
  );
}

function CategoryCard({
  category,
  spentMinor,
  onRemove,
}: {
  category: BudgetCategory;
  spentMinor: number;
  onRemove: (id: string) => void;
}) {
  const status = statusFor(spentMinor, category.monthlyLimitMinor);
  const pct = Math.min(1, utilization(spentMinor, category.monthlyLimitMinor));
  const remainingMinor = category.monthlyLimitMinor - spentMinor;

  return (
    <div
      className={`category-card ${status !== "ok" ? `category-card--${status}` : ""}`}
      style={{ ["--accent" as string]: accentFor(category) }}
    >
      <div className="category-card__top">
        <span className="category-card__badge">{category.glyph}</span>
        <span className="category-card__name">{category.name}</span>
        <button
          type="button"
          className="category-card__remove"
          aria-label={`Remove ${category.name}`}
          onClick={() => onRemove(category.id)}
        >
          &#10005;
        </button>
      </div>

      <div className="category-card__meter">
        <div
          className={`category-card__meter-fill ${status !== "ok" ? `category-card__meter-fill--${status}` : ""}`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>

      <div className="category-card__figures">
        <span className="category-card__spent">{formatMinor(spentMinor, "USD")}</span>
        <span className="category-card__limit">of {formatMinor(category.monthlyLimitMinor, "USD")}</span>
      </div>

      <div
        className={`category-card__remaining ${
          status !== "ok" ? `category-card__remaining--${status}` : ""
        }`}
      >
        {remainingMinor >= 0
          ? `${formatMinor(remainingMinor, "USD")} remaining`
          : `${formatMinor(Math.abs(remainingMinor), "USD")} over budget`}
      </div>
    </div>
  );
}

export default function Budgets() {
  const {
    categories,
    currentPeriod,
    spentByCategory,
    expenses,
    notices,
    logExpense,
    addCategory,
    removeCategory,
    simulateNextMonth,
    resetAll,
  } = useBudgets();

  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryLimit, setNewCategoryLimit] = useState("");

  const activeCategoryId = categories.some((c) => c.id === categoryId) ? categoryId : categories[0]?.id ?? "";

  const totals = useMemo(() => {
    const limit = categories.reduce((sum, c) => sum + c.monthlyLimitMinor, 0);
    const spent = categories.reduce((sum, c) => sum + (spentByCategory[c.id] ?? 0), 0);
    return { limit, spent, remaining: limit - spent };
  }, [categories, spentByCategory]);

  const daysLeft = daysRemainingInPeriod(currentPeriod, new Date());

  function handleLogExpense(e: React.FormEvent) {
    e.preventDefault();
    const amountMinor = Math.round(parseFloat(amount || "0") * 100);
    if (!activeCategoryId || !Number.isFinite(amountMinor) || amountMinor <= 0) return;
    logExpense(activeCategoryId, amountMinor, note.trim());
    setAmount("");
    setNote("");
  }

  function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    const limitMinor = Math.round(parseFloat(newCategoryLimit || "0") * 100);
    if (!newCategoryName.trim() || !Number.isFinite(limitMinor) || limitMinor <= 0) return;
    addCategory(newCategoryName.trim(), limitMinor);
    setNewCategoryName("");
    setNewCategoryLimit("");
    setIsAddingCategory(false);
  }

  const recentExpenses = expenses.slice(0, 6);
  const categoryNameById = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  return (
    <div className="budgets">
      <header className="budgets__letterhead">
        <div>
          <div className="budgets__mark">
            <span className="budgets__mark-glyph">&amp;</span>
            <span className="budgets__wordmark">Ledger &amp; Co.</span>
          </div>
          <div className="budgets__tagline">Smart Budgeting &middot; Category Tracking</div>
        </div>
        <div className="budgets__period">
          <div className="budgets__period-label">Current period</div>
          <div className="budgets__period-value">{periodLabel(currentPeriod)}</div>
          <div className="budgets__period-sub">
            {formatMinor(totals.remaining, "USD")} left of {formatMinor(totals.limit, "USD")} &middot; resets in {daysLeft}d
          </div>
        </div>
      </header>

      <div className="budgets__grid">
        <div className="budgets__col">
          <section className="panel">
            <div className="panel__head-row">
              <div>
                <h2 className="panel__title">Category budgets</h2>
                <p className="panel__subtitle">Utilization updates the moment an expense is logged.</p>
              </div>
            </div>

            <div className="categories">
              {categories.map((category) => (
                <CategoryCard
                  key={category.id}
                  category={category}
                  spentMinor={spentByCategory[category.id] ?? 0}
                  onRemove={removeCategory}
                />
              ))}
            </div>

            <div className="add-category">
              {!isAddingCategory ? (
                <button type="button" className="add-category__toggle" onClick={() => setIsAddingCategory(true)}>
                  + New category
                </button>
              ) : (
                <form className="add-category__row" onSubmit={handleAddCategory}>
                  <input
                    type="text"
                    placeholder="Category name"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    maxLength={24}
                    autoFocus
                  />
                  <input
                    type="number"
                    placeholder="Monthly limit"
                    min="0"
                    step="0.01"
                    value={newCategoryLimit}
                    onChange={(e) => setNewCategoryLimit(e.target.value)}
                  />
                  <button type="submit" className="expense-form__submit">Add</button>
                </form>
              )}
            </div>

            <div className="budgets__actions">
              <button type="button" className="budgets__ghost-btn" onClick={simulateNextMonth}>
                Simulate next month
              </button>
              <button type="button" className="budgets__ghost-btn budgets__ghost-btn--danger" onClick={resetAll}>
                Reset demo budgets
              </button>
            </div>
          </section>

          <section className="panel">
            <h2 className="panel__title">Log an expense</h2>
            <p className="panel__subtitle">Posts instantly against the selected category's monthly budget.</p>
            <form onSubmit={handleLogExpense}>
              <div className="expense-form__row">
                <label className="field">
                  <span className="field__label">Category</span>
                  <select value={activeCategoryId} onChange={(e) => setCategoryId(e.target.value)}>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label className="field field--amount">
                  <span className="field__label">Amount</span>
                  <span className="field__currency-prefix">$</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </label>
              </div>
              <div className="expense-form__row" style={{ gridTemplateColumns: "1fr" }}>
                <label className="field">
                  <span className="field__label">Note (optional)</span>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="Farmers market, cab ride, etc."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
              </div>
              <button type="submit" className="expense-form__submit" disabled={!amount || !activeCategoryId}>
                Record expense
              </button>
            </form>
          </section>
        </div>

        <div className="budgets__col">
          <section className="panel">
            <h2 className="panel__title">Notices</h2>
            <p className="panel__subtitle">Fires once a category crosses 80% and again at 100%.</p>
            <ul className="notices">
              {notices.length === 0 && <li className="notices__empty">No notices yet this period.</li>}
              {notices.slice(0, 20).map((n) => (
                <NoticeRow key={n.id} notice={n} />
              ))}
            </ul>
          </section>

          <section className="panel">
            <h2 className="panel__title">Recent expenses</h2>
            <p className="panel__subtitle">Latest entries across all categories.</p>
            <div className="recent">
              {recentExpenses.length === 0 && <div className="notices__empty">Nothing logged yet.</div>}
              {recentExpenses.map((exp) => (
                <div className="recent__row" key={exp.id}>
                  <span className="recent__label">
                    {categoryNameById[exp.categoryId] ?? "Unknown"}
                    {exp.note && <span> &middot; {exp.note}</span>}
                  </span>
                  <span className="recent__amount">{formatMinor(exp.amountMinor, "USD")}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
