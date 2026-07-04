import type { BudgetCategory, BudgetStatus, PeriodKey, PeriodRecord } from "../types/budget";

/** Thresholds (as a fraction of the limit) that trigger a "getting close" notice. */
export const APPROACHING_THRESHOLD = 0.8;
export const EXCEEDED_THRESHOLD = 1.0;

export function periodKeyFor(date: Date): PeriodKey {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function periodLabel(periodKey: PeriodKey): string {
  const [y, m] = periodKey.split("-").map(Number);
  const d = new Date(y, (m ?? 1) - 1, 1);
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** Days remaining until this period rolls over (i.e. until the 1st of next month). */
export function daysRemainingInPeriod(periodKey: PeriodKey, now: Date): number {
  const [y, m] = periodKey.split("-").map(Number);
  const firstOfNext = new Date(y, (m ?? 1), 1);
  const diffMs = firstOfNext.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function nextPeriodKey(periodKey: PeriodKey): PeriodKey {
  const [y, m] = periodKey.split("-").map(Number);
  const d = new Date(y, (m ?? 1), 1); // day 1 of the following month
  return periodKeyFor(d);
}

export function utilization(spentMinor: number, limitMinor: number): number {
  if (limitMinor <= 0) return 0;
  return spentMinor / limitMinor;
}

export function statusFor(spentMinor: number, limitMinor: number): BudgetStatus {
  const pct = utilization(spentMinor, limitMinor);
  if (pct >= EXCEEDED_THRESHOLD) return "exceeded";
  if (pct >= APPROACHING_THRESHOLD) return "approaching";
  return "ok";
}

/**
 * Given the previous and new spend for a category, returns which threshold
 * (if any) was just crossed by this expense — used so a notice fires the
 * moment a category crosses 80% / 100%, exactly once per period.
 */
export function crossedThreshold(
  prevSpentMinor: number,
  nextSpentMinor: number,
  limitMinor: number
): "approaching" | "exceeded" | null {
  const prevPct = utilization(prevSpentMinor, limitMinor);
  const nextPct = utilization(nextSpentMinor, limitMinor);
  if (prevPct < EXCEEDED_THRESHOLD && nextPct >= EXCEEDED_THRESHOLD) return "exceeded";
  if (prevPct < APPROACHING_THRESHOLD && nextPct >= APPROACHING_THRESHOLD) return "approaching";
  return null;
}

/**
 * Closes out a period into history and returns a fresh, all-zero spend map
 * for the categories going forward. Pure — callers persist the result.
 */
export function rollPeriod(
  categories: BudgetCategory[],
  closingPeriod: PeriodKey,
  spentByCategory: Record<string, number>,
  now: Date
): { record: PeriodRecord; freshSpent: Record<string, number>; nextPeriod: PeriodKey } {
  const record: PeriodRecord = {
    periodKey: closingPeriod,
    spentByCategory: { ...spentByCategory },
    limitsByCategory: Object.fromEntries(categories.map((c) => [c.id, c.monthlyLimitMinor])),
    closedAt: now.toISOString(),
  };
  const freshSpent = Object.fromEntries(categories.map((c) => [c.id, 0]));
  return { record, freshSpent, nextPeriod: periodKeyFor(now) };
}
