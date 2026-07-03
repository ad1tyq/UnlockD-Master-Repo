import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  Account,
  ManagedTransaction,
  TxCategory,
} from "../types/txmgmt";
import { makeId } from "../lib/txmgmtEngine";

const STORAGE_KEY = "txmgmt:v1";

const DEFAULT_ACCOUNTS: Account[] = [
  { id: "acct-checking", name: "Checking" },
  { id: "acct-savings", name: "Savings" },
  { id: "acct-card", name: "Credit Card" },
];

function seedTransactions(): ManagedTransaction[] {
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const day = (offset: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - offset);
    return iso(d);
  };
  const now = new Date().toISOString();
  const mk = (
    partial: Omit<ManagedTransaction, "id" | "createdAt" | "updatedAt" | "currency">
  ): ManagedTransaction => ({
    id: makeId(),
    currency: "USD",
    createdAt: now,
    updatedAt: now,
    ...partial,
  });
  return [
    mk({
      accountId: "acct-checking",
      merchant: "Blue Bottle Coffee",
      description: "Morning oat latte",
      category: "dining",
      amountMinor: -625,
      date: day(0),
    }),
    mk({
      accountId: "acct-card",
      merchant: "Whole Foods Market",
      description: "Weekly groceries",
      category: "groceries",
      amountMinor: -8432,
      date: day(1),
    }),
    mk({
      accountId: "acct-checking",
      merchant: "Acme Corp Payroll",
      description: "Bi-weekly salary",
      category: "salary",
      amountMinor: 240000,
      date: day(2),
    }),
    mk({
      accountId: "acct-card",
      merchant: "Uber",
      description: "Ride to airport",
      category: "transport",
      amountMinor: -3240,
      date: day(3),
    }),
    mk({
      accountId: "acct-checking",
      merchant: "ConEd",
      description: "Electricity — October",
      category: "utilities",
      amountMinor: -6875,
      date: day(5),
    }),
    mk({
      accountId: "acct-card",
      merchant: "Netflix",
      description: "Monthly subscription",
      category: "entertainment",
      amountMinor: -1599,
      date: day(7),
    }),
    mk({
      accountId: "acct-checking",
      merchant: "Landlord",
      description: "November rent",
      category: "rent",
      amountMinor: -180000,
      date: day(10),
    }),
  ];
}

interface Persisted {
  accounts: Account[];
  transactions: ManagedTransaction[];
}

function load(): Persisted {
  if (typeof window === "undefined")
    return { accounts: DEFAULT_ACCOUNTS, transactions: [] };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error("empty");
    const parsed = JSON.parse(raw) as Persisted;
    if (!parsed.accounts || !parsed.transactions) throw new Error("shape");
    return parsed;
  } catch {
    return {
      accounts: DEFAULT_ACCOUNTS,
      transactions: seedTransactions(),
    };
  }
}

export function useTxManagement() {
  const [state, setState] = useState<Persisted>(() => load());

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const accountsById = useMemo(() => {
    const m: Record<string, Account> = {};
    for (const a of state.accounts) m[a.id] = a;
    return m;
  }, [state.accounts]);

  const addTransaction = useCallback(
    (input: Omit<ManagedTransaction, "id" | "createdAt" | "updatedAt">) => {
      const now = new Date().toISOString();
      const txn: ManagedTransaction = {
        ...input,
        id: makeId(),
        createdAt: now,
        updatedAt: now,
      };
      setState((s) => ({ ...s, transactions: [txn, ...s.transactions] }));
      return txn;
    },
    []
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<ManagedTransaction, "id" | "createdAt">>) => {
      setState((s) => ({
        ...s,
        transactions: s.transactions.map((t) =>
          t.id === id
            ? { ...t, ...patch, updatedAt: new Date().toISOString() }
            : t
        ),
      }));
    },
    []
  );

  const deleteTransaction = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      transactions: s.transactions.filter((t) => t.id !== id),
    }));
  }, []);

  const recategorize = useCallback(
    (id: string, category: TxCategory) =>
      updateTransaction(id, { category }),
    [updateTransaction]
  );

  const resetAll = useCallback(() => {
    setState({
      accounts: DEFAULT_ACCOUNTS,
      transactions: seedTransactions(),
    });
  }, []);

  return {
    accounts: state.accounts,
    accountsById,
    transactions: state.transactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    recategorize,
    resetAll,
  };
}
