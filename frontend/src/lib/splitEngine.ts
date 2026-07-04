import type { Balance, Member, SettlementRecord, SharedExpense, SplitType } from "../types/split";

/**
 * Splits amountMinor across participantIds. For "equal", divides as evenly
 * as possible in integer minor units and hands the leftover pennies to the
 * first N participants (stable order) so the shares always sum exactly to
 * amountMinor — no float drift, no "missing cent" bugs.
 */
export function computeEqualShares(
  amountMinor: number,
  participantIds: string[]
): Record<string, number> {
  const n = participantIds.length;
  if (n === 0) return {};
  const base = Math.floor(amountMinor / n);
  const remainder = amountMinor - base * n;
  const shares: Record<string, number> = {};
  participantIds.forEach((id, i) => {
    shares[id] = base + (i < remainder ? 1 : 0);
  });
  return shares;
}

/** Validates that custom shares are non-negative and sum exactly to the total. */
export function validateCustomShares(
  amountMinor: number,
  shares: Record<string, number>
): boolean {
  const values = Object.values(shares);
  if (values.some((v) => !Number.isFinite(v) || v < 0)) return false;
  const sum = values.reduce((a, b) => a + b, 0);
  return sum === amountMinor;
}

/**
 * Net balance per member across a group's full expense history, positive
 * meaning "is owed this much overall", negative meaning "owes this much".
 * Then paid settlements are folded in so a settled debt no longer shows up
 * as outstanding.
 */
export function computeBalances(
  members: Member[],
  expenses: SharedExpense[],
  settlements: SettlementRecord[]
): Record<string, Balance> {
  const balances: Record<string, Balance> = {};
  members.forEach((m) => {
    balances[m.id] = { memberId: m.id, paidMinor: 0, owedMinor: 0, netMinor: 0 };
  });

  for (const expense of expenses) {
    if (balances[expense.payerId]) {
      balances[expense.payerId].paidMinor += expense.amountMinor;
    }
    for (const [memberId, share] of Object.entries(expense.shares)) {
      if (balances[memberId]) {
        balances[memberId].owedMinor += share;
      }
    }
  }

  for (const m of members) {
    balances[m.id].netMinor = balances[m.id].paidMinor - balances[m.id].owedMinor;
  }

  // Paid settlements move money directly between two members, independent
  // of any expense: the payer's net position improves, the receiver's drops.
  for (const s of settlements) {
    if (s.status !== "paid") continue;
    if (balances[s.fromId]) balances[s.fromId].netMinor += s.amountMinor;
    if (balances[s.toId]) balances[s.toId].netMinor -= s.amountMinor;
  }

  return balances;
}

export interface ProposedSettlement {
  fromId: string;
  toId: string;
  amountMinor: number;
}

/**
 * Greedy debt-simplification: repeatedly matches the largest creditor with
 * the largest debtor and settles the smaller of the two amounts. This is
 * the standard heuristic ("optimize cash flow") used by expense-splitting
 * apps to collapse an N-person web of debts into a near-minimal set of
 * point-to-point transactions, rather than one per original expense.
 */
export function simplifyDebts(balances: Record<string, Balance>): ProposedSettlement[] {
  const creditors = Object.values(balances)
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ id: b.memberId, amount: b.netMinor }));
  const debtors = Object.values(balances)
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ id: b.memberId, amount: -b.netMinor }));

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const result: ProposedSettlement[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const creditor = creditors[ci];
    const debtor = debtors[di];
    const amount = Math.min(creditor.amount, debtor.amount);

    if (amount > 0) {
      result.push({ fromId: debtor.id, toId: creditor.id, amountMinor: amount });
      creditor.amount -= amount;
      debtor.amount -= amount;
    }

    if (creditor.amount === 0) ci += 1;
    if (debtor.amount === 0) di += 1;
  }

  return result;
}

export function splitTypeLabel(type: SplitType): string {
  return type === "equal" ? "Split equally" : "Custom split";
}
