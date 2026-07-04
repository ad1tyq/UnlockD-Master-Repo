// ---------------------------------------------------------------------------
// Ledger domain types
// ---------------------------------------------------------------------------

export type Currency = "USD" | "EUR" | "GBP" | "INR";

export interface Account {
  id: string;
  name: string;
  holder: string;
  /** Balance stored in minor units (cents/paise) to avoid float drift. */
  balanceMinor: number;
  currency: Currency;
  accentIndex: number; // 0-4, used to pick a card colour deterministically
}

export type TransactionStatus =
  | "pending" // enqueued, awaiting the ledger lock
  | "processing" // lock acquired, validating + settling
  | "settled" // debit + credit both committed atomically
  | "failed"; // rejected — overdraft, duplicate, or validation error

export type FailureReason =
  | "insufficient_funds"
  | "duplicate_request"
  | "same_account"
  | "invalid_amount"
  | "account_not_found"
  | null;

export interface Transaction {
  id: string;
  /** Client-generated idempotency key. Re-submitting the same key is a no-op. */
  idempotencyKey: string;
  fromAccountId: string;
  toAccountId: string;
  amountMinor: number;
  currency: Currency;
  note: string;
  status: TransactionStatus;
  failureReason: FailureReason;
  createdAt: string; // ISO timestamp — submitted
  settledAt: string | null; // ISO timestamp — committed
  /** Balances captured at settlement time, for a tamper-evident audit trail. */
  fromBalanceAfterMinor: number | null;
  toBalanceAfterMinor: number | null;
}

export interface TransferRequest {
  fromAccountId: string;
  toAccountId: string;
  amountMinor: number;
  note: string;
  idempotencyKey: string;
}

export interface TransferResult {
  ok: boolean;
  transaction: Transaction;
}