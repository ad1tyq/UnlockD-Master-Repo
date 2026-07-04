import type {
  Account,
  FailureReason,
  Transaction,
  TransferRequest,
} from "../types/ledger";

/**
 * Validates a transfer against the CURRENT snapshot of accounts + the
 * in-flight/settled transaction log. Returns a failure reason or null.
 *
 * This is the single source of truth for "is this transfer allowed" —
 * called once, inside the lock, right before balances are mutated, so the
 * check and the mutation can never be split by a concurrent request.
 */
export function validateTransfer(
  req: TransferRequest,
  accounts: Record<string, Account>,
  history: Transaction[]
): FailureReason {
  if (req.fromAccountId === req.toAccountId) return "same_account";

  if (!Number.isFinite(req.amountMinor) || req.amountMinor <= 0) {
    return "invalid_amount";
  }

  const from = accounts[req.fromAccountId];
  const to = accounts[req.toAccountId];
  if (!from || !to) return "account_not_found";

  // Idempotency: a request with a key we've already accepted (settled OR
  // still pending/processing) is treated as a duplicate, not re-applied.
  const isDuplicate = history.some(
    (t) =>
      t.idempotencyKey === req.idempotencyKey &&
      t.status !== "failed"
  );
  if (isDuplicate) return "duplicate_request";

  if (from.balanceMinor < req.amountMinor) return "insufficient_funds";

  return null;
}

/**
 * Applies a validated transfer to an accounts map, returning a *new* map
 * (immutable update) with both legs of the double-entry move applied
 * together. Callers must only invoke this after validateTransfer passes,
 * and must apply it as one uninterrupted step — see useLedger's queue.
 */
export function applyTransfer(
  req: TransferRequest,
  accounts: Record<string, Account>
): Record<string, Account> {
  const from = accounts[req.fromAccountId];
  const to = accounts[req.toAccountId];

  return {
    ...accounts,
    [from.id]: { ...from, balanceMinor: from.balanceMinor - req.amountMinor },
    [to.id]: { ...to, balanceMinor: to.balanceMinor + req.amountMinor },
  };
}

export function formatMinor(minor: number, currency: string): string {
  const symbol =
    currency === "USD"
      ? "$"
      : currency === "EUR"
      ? "\u20ac"
      : currency === "GBP"
      ? "\u00a3"
      : currency === "INR"
      ? "\u20b9"
      : "";
  const major = minor / 100;
  return `${symbol}${major.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function makeId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${rand}`;
}

export const FAILURE_COPY: Record<Exclude<FailureReason, null>, string> = {
  insufficient_funds: "Insufficient funds — this transfer would overdraw the source account.",
  duplicate_request: "Duplicate transfer — an identical request was already submitted.",
  same_account: "Source and destination accounts must be different.",
  invalid_amount: "Enter an amount greater than zero.",
  account_not_found: "One of the selected accounts could not be found.",
};