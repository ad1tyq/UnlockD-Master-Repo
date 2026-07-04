import { useState } from "react";
import type { FormEvent } from "react";
import { useGoals } from "../../hooks/useGoals";
import { formatMinor } from "../../lib/ledgerEngine";
import { API_BASE_URL } from "../../lib/api";
import type { Goal } from "../../types/goal";
import "./Goals.css";

const ACCENTS = ["#c6a15b", "#3fa383", "#5c8fc1", "#b06fb0", "#c1573d"];
const EMOJI_CHOICES = ["\u{1F3AF}", "\u{1F6E1}\u{FE0F}", "\u{2708}\u{FE0F}", "\u{1F3E1}", "\u{1F393}", "\u{1F697}", "\u{1F48D}", "\u{1F4BB}"];

function accentFor(goal: Goal): string {
  return ACCENTS[goal.accent_index % ACCENTS.length];
}

function daysUntil(dateStr: string | null): string | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  const diffDays = Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return "past due";
  if (diffDays === 0) return "due today";
  return `${diffDays}d left`;
}

function GoalCard({
  goal,
  onContribute,
  onRemove,
}: {
  goal: Goal;
  onContribute: (goalId: string, amountMinor: number, note: string) => Promise<Goal>;
  onRemove: (goalId: string) => void;
}) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const pct = Math.min(100, goal.progress_pct);
  const complete = goal.saved_minor >= goal.target_minor;
  const eta = daysUntil(goal.target_date);

  async function handleContribute(e: FormEvent) {
    e.preventDefault();
    const amountMinor = Math.round(parseFloat(amount || "0") * 100);
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) return;
    setBusy(true);
    try {
      await onContribute(goal.id, amountMinor, "Manual top-up");
      setAmount("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`goal-card ${complete ? "goal-card--complete" : ""}`} style={{ ["--accent" as string]: accentFor(goal) }}>
      <div className="goal-card__top">
        <span className="goal-card__badge">{goal.emoji}</span>
        <div className="goal-card__heading">
          <span className="goal-card__name">{goal.name}</span>
          {eta && <span className="goal-card__eta">{eta}</span>}
        </div>
        <button type="button" className="goal-card__remove" aria-label={`Delete ${goal.name}`} onClick={() => onRemove(goal.id)}>
          &#10005;
        </button>
      </div>

      <div className="goal-card__meter">
        <div className="goal-card__meter-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="goal-card__figures">
        <span className="goal-card__saved">{formatMinor(goal.saved_minor, "USD")}</span>
        <span className="goal-card__target">of {formatMinor(goal.target_minor, "USD")}</span>
        <span className="goal-card__pct">{pct.toFixed(0)}%</span>
      </div>

      {complete ? (
        <div className="goal-card__complete-badge">Goal reached &#127881;</div>
      ) : (
        <form className="goal-card__contribute" onSubmit={handleContribute}>
          <span className="goal-card__currency-prefix">$</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder="Add funds"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={busy}
          />
          <button type="submit" disabled={busy}>Add</button>
        </form>
      )}
    </div>
  );
}

export default function Goals() {
  const { goals, serverStatus, error, refresh, createGoal, contribute, removeGoal } = useGoals();

  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(EMOJI_CHOICES[0]);
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const totalSaved = goals.reduce((sum, g) => sum + g.saved_minor, 0);
  const totalTarget = goals.reduce((sum, g) => sum + g.target_minor, 0);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const targetMinor = Math.round(parseFloat(targetAmount || "0") * 100);
    if (!name.trim() || !Number.isFinite(targetMinor) || targetMinor <= 0) return;
    setSubmitting(true);
    try {
      await createGoal({
        name: name.trim(),
        emoji,
        target_minor: targetMinor,
        target_date: targetDate || null,
      });
      setName("");
      setTargetAmount("");
      setTargetDate("");
      setEmoji(EMOJI_CHOICES[0]);
      setIsCreating(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="goals">
      <header className="goals__letterhead">
        <div>
          <div className="goals__mark">
            <span className="goals__mark-glyph">&#127919;</span>
            <span className="goals__wordmark">Ledger &amp; Co.</span>
          </div>
          <div className="goals__tagline">Savings Goals &middot; Live-synced with the backend</div>
        </div>
        <div className="goals__status">
          <span
            className={`goals__status-dot goals__status-dot--${serverStatus}`}
            aria-hidden="true"
          />
          <div>
            <div className="goals__status-label">
              {serverStatus === "online" && "Backend connected"}
              {serverStatus === "offline" && "Backend unreachable"}
              {serverStatus === "checking" && "Connecting&hellip;"}
            </div>
            <div className="goals__status-sub">{API_BASE_URL}</div>
          </div>
        </div>
      </header>

      {serverStatus === "offline" && (
        <div className="goals__offline-banner">
          <strong>Couldn't reach the UnlockD API.</strong> {error} Start it with{" "}
          <code>uvicorn app.main:app --reload</code> from the <code>backend/</code> folder, then{" "}
          <button type="button" onClick={refresh}>retry</button>.
        </div>
      )}

      <div className="goals__summary">
        <div>
          <span className="goals__summary-label">Total saved</span>
          <span className="goals__summary-value">{formatMinor(totalSaved, "USD")}</span>
        </div>
        <div>
          <span className="goals__summary-label">Combined target</span>
          <span className="goals__summary-value">{formatMinor(totalTarget, "USD")}</span>
        </div>
        <div>
          <span className="goals__summary-label">Active goals</span>
          <span className="goals__summary-value">{goals.length}</span>
        </div>
      </div>

      <section className="panel goals__panel">
        <div className="panel__head-row">
          <div>
            <h2 className="panel__title">Your goals</h2>
            <p className="panel__subtitle">Every goal and contribution here is stored by the FastAPI backend, not your browser.</p>
          </div>
        </div>

        <div className="goals__grid">
          {goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} onContribute={contribute} onRemove={removeGoal} />
          ))}
          {goals.length === 0 && serverStatus === "online" && (
            <p className="goals__empty">No goals yet &mdash; create your first one below.</p>
          )}
        </div>

        <div className="goals__add">
          {!isCreating ? (
            <button type="button" className="goals__add-toggle" onClick={() => setIsCreating(true)}>
              + New goal
            </button>
          ) : (
            <form className="goals__add-form" onSubmit={handleCreate}>
              <div className="goals__emoji-row">
                {EMOJI_CHOICES.map((e) => (
                  <button
                    key={e}
                    type="button"
                    className={`goals__emoji-btn ${emoji === e ? "goals__emoji-btn--active" : ""}`}
                    onClick={() => setEmoji(e)}
                  >
                    {e}
                  </button>
                ))}
              </div>
              <div className="goals__add-row">
                <input
                  type="text"
                  placeholder="Goal name, e.g. Emergency Fund"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  autoFocus
                />
                <input
                  type="number"
                  placeholder="Target amount"
                  min="0"
                  step="0.01"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                />
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
                <button type="submit" disabled={submitting}>Create</button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
