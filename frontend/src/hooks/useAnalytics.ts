import { useMemo, useState, useCallback } from "react";
import { useTxManagement } from "./useTxManagement";
import type { ManagedTransaction, TxCategory } from "../types/txmgmt";
import { CATEGORIES } from "../types/txmgmt";

export interface RecurringExpense {
  merchant: string;
  category: TxCategory;
  amountMinor: number;
  frequency: "Weekly" | "Bi-weekly" | "Monthly" | "Semi-monthly" | "Irregular";
  occurrences: number;
  lastDate: string;
  nextEstimatedDate: string;
}

export function autoCategorize(merchant: string): TxCategory {
  const m = merchant.toLowerCase();
  if (m.includes("uber") || m.includes("lyft") || m.includes("taxi") || m.includes("transit") || m.includes("subway") || m.includes("metro")) return "transport";
  if (m.includes("whole foods") || m.includes("grocer") || m.includes("supermarket") || m.includes("safeway") || m.includes("walmart") || m.includes("kroger") || m.includes("aldi")) return "groceries";
  if (m.includes("netflix") || m.includes("spotify") || m.includes("hulu") || m.includes("disney") || m.includes("hbo") || m.includes("youtube") || m.includes("steam") || m.includes("nintendo")) return "entertainment";
  if (m.includes("blue bottle") || m.includes("starbucks") || m.includes("coffee") || m.includes("restaurant") || m.includes("cafe") || m.includes("mcdonald") || m.includes("burger") || m.includes("dining")) return "dining";
  if (m.includes("rent") || m.includes("landlord") || m.includes("leasing") || m.includes("housing")) return "rent";
  if (m.includes("salary") || m.includes("payroll") || m.includes("direct deposit") || m.includes("acme corp")) return "salary";
  if (m.includes("electric") || m.includes("gas") || m.includes("coned") || m.includes("water") || m.includes("internet") || m.includes("comcast") || m.includes("at&t") || m.includes("verizon")) return "utilities";
  if (m.includes("amazon") || m.includes("target") || m.includes("apparel") || m.includes("clothing") || m.includes("nike") || m.includes("mall") || m.includes("shopping")) return "shopping";
  if (m.includes("health") || m.includes("cvs") || m.includes("walgreens") || m.includes("pharmacy") || m.includes("hospital") || m.includes("doctor") || m.includes("medical")) return "health";
  if (m.includes("transfer") || m.includes("wire") || m.includes("ach") || m.includes("zelle")) return "transfer";
  return "other";
}

export function detectRecurring(txs: ManagedTransaction[]): RecurringExpense[] {
  const groups: Record<string, ManagedTransaction[]> = {};
  for (const tx of txs) {
    const key = tx.merchant.toLowerCase().trim();
    if (!groups[key]) groups[key] = [];
    groups[key].push(tx);
  }

  const recurring: RecurringExpense[] = [];

  for (const [_, list] of Object.entries(groups)) {
    if (list.length < 2) continue;

    // Sort by date ascending
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));

    // Calculate gaps and verify amount similarity
    const gaps: number[] = [];
    const amounts = sorted.map((t) => Math.abs(t.amountMinor));
    
    // Calculate average amount
    const avgAmount = amounts.reduce((sum, a) => sum + a, 0) / amounts.length;
    
    // Check if amounts are similar (within 15% of average)
    const amountsSimilar = amounts.every((a) => Math.abs(a - avgAmount) / avgAmount < 0.15);
    if (!amountsSimilar) continue;

    // Calculate gaps in days
    for (let i = 1; i < sorted.length; i++) {
      const d1 = new Date(sorted[i - 1].date + "T00:00:00");
      const d2 = new Date(sorted[i].date + "T00:00:00");
      const gap = Math.round((d2.getTime() - d1.getTime()) / (1000 * 3600 * 24));
      gaps.push(gap);
    }

    if (gaps.length === 0) continue;

    // Find average gap
    const avgGap = gaps.reduce((sum, g) => sum + g, 0) / gaps.length;

    // Classify frequency
    let frequency: "Weekly" | "Bi-weekly" | "Monthly" | "Semi-monthly" | "Irregular" = "Irregular";
    if (avgGap >= 5 && avgGap <= 9) {
      frequency = "Weekly";
    } else if (avgGap >= 12 && avgGap <= 16) {
      frequency = "Bi-weekly";
    } else if (avgGap >= 25 && avgGap <= 35) {
      frequency = "Monthly";
    } else if (avgGap >= 10 && avgGap <= 24) {
      frequency = "Semi-monthly";
    }

    if (frequency === "Irregular") continue;

    // Calculate next estimated date
    const lastTx = sorted[sorted.length - 1];
    const lastDate = new Date(lastTx.date + "T00:00:00");
    const nextDate = new Date(lastDate);
    
    let daysToAdd = Math.round(avgGap);
    if (frequency === "Weekly") daysToAdd = 7;
    else if (frequency === "Bi-weekly") daysToAdd = 14;
    else if (frequency === "Monthly") daysToAdd = 30;
    else if (frequency === "Semi-monthly") daysToAdd = 15;

    nextDate.setDate(lastDate.getDate() + daysToAdd);

    recurring.push({
      merchant: lastTx.merchant,
      category: lastTx.category,
      amountMinor: lastTx.amountMinor,
      frequency,
      occurrences: sorted.length,
      lastDate: lastTx.date,
      nextEstimatedDate: nextDate.toISOString().slice(0, 10),
    });
  }

  return recurring;
}

export function useAnalytics() {
  const {
    transactions,
    accounts,
    accountsById,
    addTransaction,
  } = useTxManagement();

  // Filters
  const [filterAccountId, setFilterAccountId] = useState<string>("all");
  const [filterDateFrom, setFilterDateFrom] = useState<string>("");
  const [filterDateTo, setFilterDateTo] = useState<string>("");

  // Preview of parsed transactions before importing
  const [previewTxs, setPreviewTxs] = useState<Omit<ManagedTransaction, "id" | "createdAt" | "updatedAt">[]>([]);
  const [selectedPreviewIndices, setSelectedPreviewIndices] = useState<Record<number, boolean>>({});

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (filterAccountId !== "all" && t.accountId !== filterAccountId) return false;
      if (filterDateFrom && t.date < filterDateFrom) return false;
      if (filterDateTo && t.date > filterDateTo) return false;
      return true;
    });
  }, [transactions, filterAccountId, filterDateFrom, filterDateTo]);

  // Analytics Math
  const stats = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;

    for (const t of filteredTransactions) {
      if (t.amountMinor > 0) {
        totalIncome += t.amountMinor;
      } else {
        totalExpense += Math.abs(t.amountMinor);
      }
    }

    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

    return {
      totalIncome,
      totalExpense,
      netSavings,
      savingsRate,
    };
  }, [filteredTransactions]);

  // Category chart breakdown
  const categoryData = useMemo(() => {
    const breakdown: Record<TxCategory, number> = {} as Record<TxCategory, number>;
    for (const cat of CATEGORIES) {
      breakdown[cat] = 0;
    }

    let totalSpent = 0;
    for (const t of filteredTransactions) {
      if (t.amountMinor < 0) {
        breakdown[t.category] += Math.abs(t.amountMinor);
        totalSpent += Math.abs(t.amountMinor);
      }
    }

    return CATEGORIES.map((cat) => ({
      category: cat,
      amountMinor: breakdown[cat],
      percentage: totalSpent > 0 ? (breakdown[cat] / totalSpent) * 100 : 0,
    })).filter((c) => c.amountMinor > 0);
  }, [filteredTransactions]);

  // Spending over time trend data (daily cumulative)
  const trendData = useMemo(() => {
    if (filteredTransactions.length === 0) return [];

    // Sort ascending
    const sorted = [...filteredTransactions].sort((a, b) => a.date.localeCompare(b.date));

    // Group by date
    const daily: Record<string, { income: number; expense: number }> = {};
    for (const t of sorted) {
      if (!daily[t.date]) daily[t.date] = { income: 0, expense: 0 };
      if (t.amountMinor > 0) {
        daily[t.date].income += t.amountMinor;
      } else {
        daily[t.date].expense += Math.abs(t.amountMinor);
      }
    }

    const dates = Object.keys(daily).sort();
    let cumulativeExpense = 0;
    let cumulativeIncome = 0;

    return dates.map((date) => {
      cumulativeExpense += daily[date].expense;
      cumulativeIncome += daily[date].income;
      return {
        date,
        expense: daily[date].expense,
        income: daily[date].income,
        cumulativeExpense,
        cumulativeIncome,
      };
    });
  }, [filteredTransactions]);

  // Recurring Transactions
  const recurringExpenses = useMemo(() => {
    return detectRecurring(transactions);
  }, [transactions]);

  // Actions
  const addPreviewToLedger = useCallback(() => {
    const toImport = previewTxs.filter((_, idx) => selectedPreviewIndices[idx]);
    for (const t of toImport) {
      addTransaction(t);
    }
    setPreviewTxs([]);
    setSelectedPreviewIndices({});
  }, [previewTxs, selectedPreviewIndices, addTransaction]);

  const toggleSelectAllPreview = useCallback(() => {
    setSelectedPreviewIndices((prev) => {
      const allSelected = previewTxs.every((_, idx) => prev[idx]);
      const next: Record<number, boolean> = {};
      previewTxs.forEach((_, idx) => {
        next[idx] = !allSelected;
      });
      return next;
    });
  }, [previewTxs]);

  const toggleSelectPreview = useCallback((idx: number) => {
    setSelectedPreviewIndices((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  }, []);

  const updatePreviewRow = useCallback((idx: number, patch: Partial<Omit<ManagedTransaction, "id" | "createdAt" | "updatedAt">>) => {
    setPreviewTxs((prev) =>
      prev.map((t, i) => (i === idx ? { ...t, ...patch } as typeof t : t))
    );
  }, []);

  return {
    accounts,
    accountsById,
    transactions: filteredTransactions,
    stats,
    categoryData,
    trendData,
    recurringExpenses,
    // Filters
    filterAccountId,
    setFilterAccountId,
    filterDateFrom,
    setFilterDateFrom,
    filterDateTo,
    setFilterDateTo,
    // Preview Management
    previewTxs,
    setPreviewTxs,
    selectedPreviewIndices,
    setSelectedPreviewIndices,
    addPreviewToLedger,
    toggleSelectAllPreview,
    toggleSelectPreview,
    updatePreviewRow,
  };
}
