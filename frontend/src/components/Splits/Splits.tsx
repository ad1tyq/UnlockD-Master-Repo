import { useMemo, useState } from "react";
import type { Member, SettlementRecord, SharedExpense, SplitType } from "../../types/split";
import { formatMinor } from "../../lib/ledgerEngine";
import { computeBalances, validateCustomShares } from "../../lib/splitEngine";
import { useSplitGroups } from "../../hooks/useSplitGroups";
import "./Splits.css";

const ACCENTS = ["#c6a15b", "#3fa383", "#5c8fc1", "#b06fb0", "#c1573d"];

function accentFor(index: number): string {
  return ACCENTS[index % ACCENTS.length];
}

function initials(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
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

export default function Splits() {
  const {
    groups,
    activeGroup,
    expenses,
    settlements,
    setActiveGroup,
    createGroup,
    addMember,
    addExpense,
    generateSettlementPlan,
    markSettlementPaid,
    resetAll,
  } = useSplitGroups();

  const members = activeGroup?.members ?? [];
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));

  const balances = useMemo(
    () => (activeGroup ? computeBalances(members, expenses, settlements) : {}),
    [activeGroup, members, expenses, settlements]
  );

  const groupTotalMinor = expenses.reduce((sum, e) => sum + e.amountMinor, 0);

  // ---- new group ----
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupMembers, setNewGroupMembers] = useState("");

  function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    const names = newGroupMembers.split(",").map((n) => n.trim()).filter(Boolean);
    if (!newGroupName.trim() || names.length === 0) return;
    createGroup(newGroupName.trim(), names);
    setNewGroupName("");
    setNewGroupMembers("");
    setIsCreatingGroup(false);
  }

  // ---- add member ----
  const [newMemberName, setNewMemberName] = useState("");
  function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemberName.trim() || !activeGroup) return;
    addMember(activeGroup.id, newMemberName.trim());
    setNewMemberName("");
  }

  // ---- add expense ----
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [payerId, setPayerId] = useState(members[0]?.id ?? "");
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [participantIds, setParticipantIds] = useState<string[]>(members.map((m) => m.id));
  const [customShares, setCustomShares] = useState<Record<string, string>>({});

  const activePayerId = members.some((m) => m.id === payerId) ? payerId : members[0]?.id ?? "";
  const amountMinor = Math.round(parseFloat(amount || "0") * 100);

  const customSum = participantIds.reduce(
    (sum, id) => sum + Math.round(parseFloat(customShares[id] || "0") * 100),
    0
  );
  const customIsBalanced = splitType !== "custom" || customSum === amountMinor;

  function toggleParticipant(memberId: string) {
    setParticipantIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  }

  function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup || !activePayerId) return;
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) return;
    if (participantIds.length === 0) return;

    if (splitType === "custom") {
      const shares: Record<string, number> = {};
      participantIds.forEach((id) => {
        shares[id] = Math.round(parseFloat(customShares[id] || "0") * 100);
      });
      if (!validateCustomShares(amountMinor, shares)) return;
      addExpense({
        groupId: activeGroup.id,
        description,
        amountMinor,
        payerId: activePayerId,
        splitType,
        participantIds,
        customShares: shares,
      });
    } else {
      addExpense({
        groupId: activeGroup.id,
        description,
        amountMinor,
        payerId: activePayerId,
        splitType,
        participantIds,
      });
    }

    setDescription("");
    setAmount("");
    setCustomShares({});
  }

  if (!activeGroup) {
    return (
      <div className="splits">
        <p>No groups yet.</p>
      </div>
    );
  }

  return (
    <div className="splits">
      <header className="splits__letterhead">
        <div>
          <div className="splits__mark">
            <span className="splits__mark-glyph">&amp;</span>
            <span className="splits__wordmark">Ledger &amp; Co.</span>
          </div>
          <div className="splits__tagline">Bill Splitting &middot; Groups &amp; Settlements</div>
        </div>
        <div className="splits__group-total">
          <div className="splits__group-total-label">{activeGroup.name} total</div>
          <div className="splits__group-total-value">{formatMinor(groupTotalMinor, "USD")}</div>
        </div>
      </header>

      <div className="group-tabs">
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            className={`group-tabs__tab ${g.id === activeGroup.id ? "group-tabs__tab--active" : ""}`}
            onClick={() => setActiveGroup(g.id)}
          >
            {g.name}
          </button>
        ))}
        <button type="button" className="group-tabs__new" onClick={() => setIsCreatingGroup((v) => !v)}>
          + New group
        </button>
      </div>

      {isCreatingGroup && (
        <form className="new-group-form" onSubmit={handleCreateGroup}>
          <input
            type="text"
            placeholder="Group name (e.g. Flatmates)"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
          />
          <input
            type="text"
            placeholder="Members, comma separated (e.g. Alice, Ben, Chloe)"
            value={newGroupMembers}
            onChange={(e) => setNewGroupMembers(e.target.value)}
          />
          <div className="new-group-form__actions">
            <button type="button" onClick={() => setIsCreatingGroup(false)}>Cancel</button>
            <button type="submit">Create group</button>
          </div>
        </form>
      )}

      <div className="splits__grid">
        <div className="splits__col">
          <section className="panel">
            <h2 className="panel__title">Members</h2>
            <p className="panel__subtitle">Everyone sharing expenses in {activeGroup.name}.</p>
            <div className="members">
              {members.map((m) => (
                <span key={m.id} className="member-chip">
                  <span className="member-chip__badge" style={{ ["--accent" as string]: accentFor(m.accentIndex) }}>
                    {initials(m.name)}
                  </span>
                  {m.name}
                </span>
              ))}
            </div>
            <form className="member-add" onSubmit={handleAddMember}>
              <input
                type="text"
                placeholder="Add a member"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                maxLength={24}
              />
              <button type="submit">Add</button>
            </form>
          </section>

          <section className="panel">
            <h2 className="panel__title">Add expense</h2>
            <p className="panel__subtitle">Split equally, or set a custom amount per person.</p>
            <form onSubmit={handleAddExpense}>
              <div className="expense-form__row">
                <label className="field">
                  <span className="field__label">Description</span>
                  <input
                    type="text"
                    placeholder="Dinner, tickets, etc."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={60}
                  />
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

              <label className="field" style={{ marginBottom: 12 }}>
                <span className="field__label">Paid by</span>
                <select value={activePayerId} onChange={(e) => setPayerId(e.target.value)}>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </label>

              <div className="split-type-toggle">
                <button
                  type="button"
                  className={splitType === "equal" ? "is-active" : ""}
                  onClick={() => setSplitType("equal")}
                >
                  Split equally
                </button>
                <button
                  type="button"
                  className={splitType === "custom" ? "is-active" : ""}
                  onClick={() => setSplitType("custom")}
                >
                  Custom split
                </button>
              </div>

              <div className="participants">
                {members.map((m: Member) => (
                  <div className="participant-row" key={m.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={participantIds.includes(m.id)}
                        onChange={() => toggleParticipant(m.id)}
                      />
                      {m.name}
                    </label>
                    {splitType === "custom" && participantIds.includes(m.id) && (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={customShares[m.id] ?? ""}
                        onChange={(e) =>
                          setCustomShares((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                      />
                    )}
                  </div>
                ))}
              </div>

              {splitType === "custom" && (
                <div className={`participants__sum ${customIsBalanced ? "" : "is-off"}`}>
                  {formatMinor(customSum, "USD")} entered of {formatMinor(Number.isFinite(amountMinor) ? amountMinor : 0, "USD")}
                </div>
              )}

              <button
                type="submit"
                className="expense-form__submit"
                disabled={
                  !amount ||
                  participantIds.length === 0 ||
                  !activePayerId ||
                  (splitType === "custom" && !customIsBalanced)
                }
              >
                Add expense
              </button>
            </form>
          </section>

          <section className="panel">
            <h2 className="panel__title">Expenses</h2>
            <p className="panel__subtitle">Newest first &mdash; every entry feeds the balances below.</p>
            <div className="expense-list">
              {expenses.length === 0 && <div className="settlements__empty">No expenses logged yet.</div>}
              {expenses.map((e: SharedExpense) => (
                <div className="expense-row" key={e.id}>
                  <div className="expense-row__top">
                    <span className="expense-row__desc">{e.description}</span>
                    <span className="expense-row__amount">{formatMinor(e.amountMinor, "USD")}</span>
                  </div>
                  <div className="expense-row__meta">
                    Paid by {memberById[e.payerId]?.name ?? "Unknown"} &middot; {e.splitType === "equal" ? "split equally" : "custom split"} &middot; {timeAgo(e.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="splits__col">
          <section className="panel">
            <h2 className="panel__title">Balances</h2>
            <p className="panel__subtitle">Net position per member, updated with every expense.</p>
            <div className="balances">
              {members.map((m) => {
                const b = balances[m.id];
                const net = b?.netMinor ?? 0;
                const kind = net > 0 ? "positive" : net < 0 ? "negative" : "zero";
                return (
                  <div className="balance-row" key={m.id}>
                    <span className="balance-row__badge" style={{ ["--accent" as string]: accentFor(m.accentIndex) }}>
                      {initials(m.name)}
                    </span>
                    <span className="balance-row__name">{m.name}</span>
                    <span className="balance-row__figures">
                      <div className={`balance-row__net balance-row__net--${kind}`}>
                        {net === 0
                          ? "settled up"
                          : net > 0
                          ? `is owed ${formatMinor(net, "USD")}`
                          : `owes ${formatMinor(Math.abs(net), "USD")}`}
                      </div>
                      <div className="balance-row__sub">
                        paid {formatMinor(b?.paidMinor ?? 0, "USD")} &middot; share {formatMinor(b?.owedMinor ?? 0, "USD")}
                      </div>
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <h2 className="panel__title">Settlement plan</h2>
            <p className="panel__subtitle">
              Optimized to the fewest possible payments &mdash; not one per expense.
            </p>
            <div className="settlement-plan__actions">
              <button
                type="button"
                className="settlement-plan__generate"
                onClick={() => generateSettlementPlan(activeGroup.id)}
              >
                Generate settlement plan
              </button>
              <button type="button" className="settlement-plan__ghost" onClick={resetAll}>
                Reset demo groups
              </button>
            </div>
            <div className="settlements">
              {settlements.length === 0 && (
                <div className="settlements__empty">No plan yet &mdash; generate one to see who pays whom.</div>
              )}
              {settlements.map((s: SettlementRecord) => (
                <div className={`settlement-row ${s.status === "paid" ? "settlement-row--paid" : ""}`} key={s.id}>
                  <span className="settlement-row__route">
                    {memberById[s.fromId]?.name ?? "Unknown"} <span>owes</span> {memberById[s.toId]?.name ?? "Unknown"}
                  </span>
                  <span className="settlement-row__amount">{formatMinor(s.amountMinor, "USD")}</span>
                  {s.status === "pending" ? (
                    <button
                      type="button"
                      className="settlement-row__action settlement-row__action--pending"
                      onClick={() => markSettlementPaid(s.id)}
                    >
                      Mark paid
                    </button>
                  ) : (
                    <span className="settlement-row__action settlement-row__action--paid">Paid</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
