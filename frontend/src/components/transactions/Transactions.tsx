import { useMemo, useState } from "react";
import type { Account, Transaction, TransactionStatus } from "../../types/ledger";
import { FAILURE_COPY, formatMinor, makeId } from "../../lib/ledgerEngine";
import { useLedger } from "../../hooks/useLedger";
import "/Transactions.css";

const ACCENTS = ["#c6a15b", "#3fa383", "#5c8fc1", "#b06fb0", "#c1573d"];

function accentFor(account: Account): string {
  return ACCENTS[account.accentIndex % ACCENTS.length];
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

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

const SEAL_GLYPH: Record<TransactionStatus, string> = {
  pending: "\u2022",
  processing: "\u21bb",
  settled: "\u2713",
  failed: "\u2715",
};

function StatusSeal({ status }: { status: TransactionStatus }) {
  return (
    <span className={`entry__seal entry__seal--${status}`} aria-hidden="true">
      {SEAL_GLYPH[status]}
    </span>
  );
}

function LedgerEntry({ txn, accounts }: { txn: Transaction; accounts: Record<string, Account> }) {
  const from = accounts[txn.fromAccountId];
  const to = accounts[txn.toAccountId];
  const isFailed = txn.status === "failed";

  return (
    <li className={`entry ${isFailed ? "entry--failed" : ""}`}>
      <StatusSeal status={txn.status} />
      <div className="entry__body">
        <div className="entry__route">
          {from?.name ?? "Unknown"} <span aria-hidden="true">&rarr;</span> {to?.name ?? "Unknown"}
        </div>
        <div className="entry__meta">
          <span>{clockTime(txn.createdAt)}</span>
          <span>&middot;</span>
          <span>{timeAgo(txn.createdAt)}</span>
          <span>&middot;</span>
          <span>{txn.id.slice(-8)}</span>
        </div>
        {txn.note && <div className="entry__note">&ldquo;{txn.note}&rdquo;</div>}
        {isFailed && txn.failureReason && (
          <div className="entry__reason">{FAILURE_COPY[txn.failureReason]}</div>
        )}
      </div>
      <div className="entry__right">
        <div className={`entry__amount ${isFailed ? "entry__amount--failed" : ""}`}>
          {formatMinor(txn.amountMinor, txn.currency)}
        </div>
        <div className={`entry__status entry__status--${txn.status}`}>{txn.status}</div>
      </div>
    </li>
  );
}

export default function Transactions() {
  const { accounts, transactions, submitTransfer, resetLedger } = useLedger();
  const accountsById = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const [fromId, setFromId] = useState(accounts[0]?.id ?? "");
  const [toId, setToId] = useState(accounts[1]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [flashAccountId, setFlashAccountId] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeId("req"));

  const fromAccount = accountsById[fromId];
  const amountMinor = Math.round(parseFloat(amount || "0") * 100);
  const overOverdraft =
    fromAccount && amount !== "" && Number.isFinite(amountMinor) && amountMinor > fromAccount.balanceMinor;
  const sameAccount = fromId !== "" && fromId === toId;

  const totalMinor = accounts.reduce((sum, a) => sum + a.balanceMinor, 0);

  function swapAccounts() {
    setFromId(toId);
    setToId(fromId);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    if (!fromAccount || !toId || sameAccount) return;
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      setBanner({ kind: "error", text: "Enter an amount greater than zero." });
      return;
    }
    if (overOverdraft) {
      setBanner({ kind: "error", text: "That exceeds the available balance in the source account." });
      return;
    }

    setIsSubmitting(true);
    const result = await submitTransfer({
      fromAccountId: fromId,
      toAccountId: toId,
      amountMinor,
      note: note.trim(),
      idempotencyKey,
    });
    setIsSubmitting(false);

    if (result.status === "settled") {
      setBanner({ kind: "success", text: `Transferred ${formatMinor(amountMinor, fromAccount.currency)}. Settled and posted to the ledger.` });
      setFlashAccountId(fromId);
      setAmount("");
      setNote("");
      setIdempotencyKey(makeId("req")); // fresh key for the next distinct request
      setTimeout(() => setFlashAccountId(null), 900);
    } else if (result.failureReason) {
      setBanner({ kind: "error", text: FAILURE_COPY[result.failureReason] });
      // Duplicate-safe: keep the same idempotency key only for a genuine
      // retry of the same request; regenerate for anything else so the
      // person isn't locked out after fixing the input.
      if (result.failureReason !== "duplicate_request") {
        setIdempotencyKey(makeId("req"));
      }
    }
  }

  return (
    <div className="ledger">
      <header className="ledger__letterhead">
        <div>
          <div className="ledger__mark">
            <span className="ledger__mark-glyph">&amp;</span>
            <span className="ledger__wordmark">Ledger &amp; Co.</span>
          </div>
          <div className="ledger__tagline">Transfers &middot; Balances &middot; Clearing</div>
        </div>
        <div className="ledger__totals">
          <div className="ledger__totals-label">Combined balance</div>
          <div className="ledger__totals-value">{formatMinor(totalMinor, "USD")}</div>
        </div>
      </header>

      <div className="ledger__grid">
        <div className="ledger__col">
          <section className="panel">
            <h2 className="panel__title">Accounts</h2>
            <p className="panel__subtitle">Tap an account to set it as the transfer source.</p>
            <div className="accounts">
              {accounts.map((account) => (
                <button
                  key={account.id}
                  type="button"
                  className="account-card"
                  style={{ ["--accent" as string]: accentFor(account) }}
                  aria-pressed={account.id === fromId}
                  onClick={() => setFromId(account.id)}
                >
                  <span className="account-card__tag">{account.id === fromId ? "Source" : account.name}</span>
                  <div className="account-card__name">{account.name}</div>
                  <div className="account-card__holder">{account.holder}</div>
                  <div className={`account-card__balance ${flashAccountId === account.id ? "is-flashing" : ""}`}>
                    {formatMinor(account.balanceMinor, account.currency)}
                  </div>
                </button>
              ))}
            </div>
            <button type="button" className="ledger__reset" onClick={resetLedger}>
              Reset demo ledger
            </button>
          </section>

          <section className="panel">
            <h2 className="panel__title">New transfer</h2>
            <p className="panel__subtitle">Processed atomically &mdash; both legs post