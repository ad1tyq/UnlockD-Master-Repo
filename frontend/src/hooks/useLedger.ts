import { useCallback, useEffect, useRef, useState } from "react";
import type { Account, Transaction, TransferRequest } from "../types/ledger";
import { applyTransfer, makeId, validateTransfer } from "../lib/ledgerEngine";

const STORAGE_KEY = "ledger:v1";
const SETTLEMENT_DELAY_MS = 900;

interface LedgerSnapshot {
  accounts: Record<string, Account>;
  transactions: Transaction[];
}

function seedAccounts(): Record<string, Account> {
  const seeds: Account[] = [
    { id: "acc_checking", name: "Checking", holder: "You", balanceMinor: 482_030, currency: "USD", accentIndex: 0 },
    { id: "acc_savings", name: "Savings", holder: "You", balanceMinor: 1_204_500, currency: "USD", accentIndex: 1 },
    { id: "acc_vault", name: "Vault", holder: "You", balanceMinor: 56_000, currency: "USD", accentIndex: 2 },
    { id: "acc_business", name: "Business", holder: "Atlas Studio LLC", balanceMinor: 932_175, currency: "USD", accentIndex: 3 },
  ];
  return Object.fromEntries(seeds.map((a) => [a.id, a]));
}

function loadSnapshot(): LedgerSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LedgerSnapshot;
      if (parsed.accounts && parsed.transactions) return parsed;
    }
  } catch {
    // corrupt/blocked storage — fall back to a fresh seed
  }
  return { accounts: seedAccounts(), transactions: [] };
}

export function useLedger() {
  const initial = useRef<LedgerSnapshot>(loadSnapshot());
  const [accounts, setAccounts] = useState<Record<string, Account>>(initial.current.accounts);
  const [transactions, setTransactions] = useState<Transaction[]>(initial.current.transactions);

  // Authoritative in-memory snapshot. React state updates are async/batched,
  // so concurrent submissions validate against these refs (kept perfectly in
  // sync, synchronously) rather than against a stale render's closure.
  const accountsRef = useRef(accounts);
  const transactionsRef = useRef(transactions);
  accountsRef.current = accounts;
  transactionsRef.current = transactions;

  // A promise-chain mutex. Every transfer is appended to this chain, so
  // "validate, then debit+credit" can never interleave with another
  // transfer's validate/mutate step — that's what makes the pair atomic.
  const lockRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ accounts, transactions }));
  }, [accounts, transactions]);

  const submitTransfer = useCallback((req: TransferRequest): Promise<Transaction> => {
    const txId = makeId("txn");
    const base: Transaction = {
      id: txId,
      idempotencyKey: req.idempotencyKey,
      fromAccountId: req.fromAccountId,
      toAccountId: req.toAccountId,
      amountMinor: req.amountMinor,
      currency: accountsRef.current[req.fromAccountId]?.currency ?? "USD",
      note: req.note,
      status: "pending",
      failureReason: null,
      createdAt: new Date().toISOString(),
      settledAt: null,
      fromBalanceAfterMinor: null,
      toBalanceAfterMinor: null,
    };

    // Cheap synchronous duplicate guard — a repeated key never even joins
    // the queue, so double-clicks or resubmits are rejected instantly.
    const alreadySeen = transactionsRef.current.some(
      (t) => t.idempotencyKey === req.idempotencyKey && t.status !== "failed"
    );
    if (alreadySeen) {
      const dup: Transaction = { ...base, status: "failed", failureReason: "duplicate_request" };
      transactionsRef.current = [dup, ...transactionsRef.current];
      setTransactions((prev) => [dup, ...prev]);
      return Promise.resolve(dup);
    }

    transactionsRef.current = [base, ...transactionsRef.current];
    setTransactions((prev) => [base, ...prev]);

    const run = async (): Promise<Transaction> => {
      transactionsRef.current = transactionsRef.current.map((t) =>
        t.id === txId ? { ...t, status: "processing" } : t
      );
      setTransactions((prev) => prev.map((t) => (t.id === txId ? { ...t, status: "processing" } : t)));

      // Simulated clearing latency — cosmetic only. The validate+apply pair
      // below is still a single, uninterrupted, synchronous step.
      await new Promise((resolve) => setTimeout(resolve, SETTLEMENT_DELAY_MS));

     const historyWithoutCurrent = transactionsRef.current.filter(
  (t) => t.id !== txId
);

const reason = validateTransfer(
  req,
  accountsRef.current,
  historyWithoutCurrent
);

if (reason) {
  const failed: Transaction = {
    ...base,
    status: "failed",
    failureReason: reason,
  };

  transactionsRef.current = transactionsRef.current.map((t) =>
    t.id === txId ? failed : t
  );

  setTransactions((prev) =>
    prev.map((t) => (t.id === txId ? failed : t))
  );

  return failed;
}

      const nextAccounts = applyTransfer(req, accountsRef.current);
      accountsRef.current = nextAccounts;
      setAccounts(nextAccounts);

      const settled: Transaction = {
        ...base,
        status: "settled",
        settledAt: new Date().toISOString(),
        fromBalanceAfterMinor: nextAccounts[req.fromAccountId].balanceMinor,
        toBalanceAfterMinor: nextAccounts[req.toAccountId].balanceMinor,
      };
      transactionsRef.current = transactionsRef.current.map((t) => (t.id === txId ? settled : t));
      setTransactions((prev) => prev.map((t) => (t.id === txId ? settled : t)));
      return settled;
    };

    const resultPromise = lockRef.current.then(run);
    // Keep the chain alive no matter the outcome so one failure never wedges
    // every transfer submitted after it.
    lockRef.current = resultPromise.then(
      () => undefined,
      () => undefined
    );
    return resultPromise;
  }, []);

  const resetLedger = useCallback(() => {
    const fresh = seedAccounts();
    accountsRef.current = fresh;
    transactionsRef.current = [];
    setAccounts(fresh);
    setTransactions([]);
  }, []);

  const orderedAccounts = Object.values(accounts).sort((a, b) => a.accentIndex - b.accentIndex);

  return { accounts: orderedAccounts, transactions, submitTransfer, resetLedger };
}