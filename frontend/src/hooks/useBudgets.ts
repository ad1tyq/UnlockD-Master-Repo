import { useCallback, useEffect, useRef, useState } from "react";
import type { BudgetCategory, BudgetState, Expense, Notice } from "../types/budget";
import {
  crossedThreshold,
  nextPeriodKey,
  periodKeyFor,
  rollPeriod,
} from "../lib/budgetEngine";
import { makeId } from "../lib/ledgerEngine";

const STORAGE_KEY = "budgets:v1";
const CHECK_INTERVAL_MS = 60_000; // re-check for a month rollover once a minute

function seedCategories(): BudgetCategory[] {
  return [
    { id: "cat_groceries", name: "Groceries", glyph: "G", monthlyLimitMinor: 45_000, accentIndex: 0 },
    { id: "cat_dining", name: "Dining & Coffee", glyph: "D", monthlyLimitMinor: 18_000, accentIndex: 1 },
    { id: "cat_transport", name: "Transport", glyph: "T", monthlyLimitMinor: 12_000, accentIndex: 2 },
    { id: "cat_utilities", name: "Utilities", glyph: "U", monthlyLimitMinor: 22_000, accentIndex: 3 },
    { id: "cat_entertainment", name: "Entertainment", glyph: "E", monthlyLimitMinor: 9_000, accentIndex: 4 },
    { id: "cat_shopping", name: "Shopping", glyph: "S", monthlyLimitMinor: 15_000, accentIndex: 0 },
  ];
}

function seedState(): BudgetState {
  const categories = seedCategories();
  return {
    categories,
    currentPeriod: periodKeyFor(new Date()),
    spentByCategory: Object.fromEntries(categories.map((c) => [c.id, 0])),
    expenses: [],
    history: [],
    notices: [],
    firedThresholds: [],
  };
}

function loadState(): BudgetState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BudgetState;
      if (parsed.categories && parsed.spentByCategory && parsed.currentPeriod) return parsed;
    }
  } catch {
    // corrupt/blocked storage — fall back to a fresh seed
  }
  return seedState();
}

export function useBudgets() {
  const initial = useRef<BudgetState>(loadState());
  const [state, setState] = useState<BudgetState>(initial.current);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  /** Closes the current month into history and starts a fresh, zeroed one. */
  const checkForRollover = useCallback(() => {
    setState((prev) => {
      const now = new Date();
      const livePeriod = periodKeyFor(now);
      if (livePeriod === prev.currentPeriod) return prev;

      const { record, freshSpent, nextPeriod } = rollPeriod(
        prev.categories,
        prev.currentPeriod,
        prev.spentByCategory,
        now
      );
      const resetNotice: Notice = {
        id: makeId("notice"),
        type: "reset",
        categoryId: null,
        message: `${prev.categories.length} budgets reset for the new month.`,
        createdAt: now.toISOString(),
        periodKey: nextPeriod,
      };
      return {
        ...prev,
        currentPeriod: nextPeriod,
        spentByCategory: freshSpent,
        history: [record, ...prev.history],
        notices: [resetNotice, ...prev.notices],
        firedThresholds: [],
      };
    });
  }, []);

  useEffect(() => {
    checkForRollover();
    const interval = setInterval(checkForRollover, CHECK_INTERVAL_MS);
    const onVisible = () => document.visibilityState === "visible" && checkForRollover();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [checkForRollover]);

  const logExpense = useCallback((categoryId: string, amountMinor: number, note: string) => {
    setState((prev) => {
      const category = prev.categories.find((c) => c.id === categoryId);
      if (!category || !Number.isFinite(amountMinor) || amountMinor <= 0) return prev;

      const prevSpent = prev.spentByCategory[categoryId] ?? 0;
      const nextSpent = prevSpent + amountMinor;
      const crossed = crossedThreshold(prevSpent, nextSpent, category.monthlyLimitMinor);

      const thresholdKey = `${prev.currentPeriod}:${categoryId}:${crossed}`;
      const alreadyFired = crossed !== null && prev.firedThresholds.includes(thresholdKey);

      const now = new Date();
      const newNotices: Notice[] = [];
      if (crossed && !alreadyFired) {
        newNotices.push({
          id: makeId("notice"),
          type: crossed,
          categoryId,
          message:
            crossed === "exceeded"
              ? `${category.name} has gone over its monthly budget.`
              : `${category.name} is at ${Math.round((nextSpent / category.monthlyLimitMinor) * 100)}% of its monthly budget.`,
          createdAt: now.toISOString(),
          periodKey: prev.currentPeriod,
        });
      }

      const expense: Expense = {
        id: makeId("exp"),
        categoryId,
        amountMinor,
        note: note.trim(),
        createdAt: now.toISOString(),
        periodKey: prev.currentPeriod,
      };

      return {
        ...prev,
        spentByCategory: { ...prev.spentByCategory, [categoryId]: nextSpent },
        expenses: [expense, ...prev.expenses],
        notices: newNotices.length ? [...newNotices, ...prev.notices] : prev.notices,
        firedThresholds:
          crossed && !alreadyFired ? [...prev.firedThresholds, thresholdKey] : prev.firedThresholds,
      };
    });
  }, []);

  const addCategory = useCallback((name: string, monthlyLimitMinor: number) => {
    setState((prev) => {
      const id = makeId("cat");
      const category: BudgetCategory = {
        id,
        name,
        glyph: name.trim().charAt(0).toUpperCase() || "?",
        monthlyLimitMinor,
        accentIndex: prev.categories.length % 5,
      };
      return {
        ...prev,
        categories: [...prev.categories, category],
        spentByCategory: { ...prev.spentByCategory, [id]: 0 },
      };
    });
  }, []);

  const removeCategory = useCallback((categoryId: string) => {
    setState((prev) => {
      const { [categoryId]: _removed, ...rest } = prev.spentByCategory;
      return {
        ...prev,
        categories: prev.categories.filter((c) => c.id !== categoryId),
        spentByCategory: rest,
      };
    });
  }, []);

  const updateLimit = useCallback((categoryId: string, monthlyLimitMinor: number) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === categoryId ? { ...c, monthlyLimitMinor } : c
      ),
    }));
  }, []);

  /** Demo helper: manually advance to the next month so the reset behaviour
   * can be shown without waiting for a real month boundary. Not part of the
   * normal auto-reset path (that's `checkForRollover`, driven by real time). */
  const simulateNextMonth = useCallback(() => {
    setState((prev) => {
      const now = new Date();
      const { record, freshSpent } = rollPeriod(
        prev.categories,
        prev.currentPeriod,
        prev.spentByCategory,
        now
      );
      const forcedNextPeriod = nextPeriodKey(prev.currentPeriod);
      const resetNotice: Notice = {
        id: makeId("notice"),
        type: "reset",
        categoryId: null,
        message: `${prev.categories.length} budgets reset for the new month (simulated).`,
        createdAt: now.toISOString(),
        periodKey: forcedNextPeriod,
      };
      return {
        ...prev,
        currentPeriod: forcedNextPeriod,
        spentByCategory: freshSpent,
        history: [{ ...record, periodKey: prev.currentPeriod }, ...prev.history],
        notices: [resetNotice, ...prev.notices],
        firedThresholds: [],
      };
    });
  }, []);

  const resetAll = useCallback(() => {
    setState(seedState());
  }, []);

  return {
    categories: state.categories,
    currentPeriod: state.currentPeriod,
    spentByCategory: state.spentByCategory,
    expenses: state.expenses,
    history: state.history,
    notices: state.notices,
    logExpense,
    addCategory,
    removeCategory,
    updateLimit,
    simulateNextMonth,
    resetAll,
  };
}
