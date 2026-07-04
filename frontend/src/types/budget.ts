export interface BudgetCategory {
  id: string;
  name: string;
  /** Single letter/glyph shown in the category badge. */
  glyph: string;
  monthlyLimitMinor: number;
  accentIndex: number;
}

/** "YYYY-MM" — identifies a calendar month, used as the reset boundary. */
export type PeriodKey = string;

export interface Expense {
  id: string;
  categoryId: string;
  amountMinor: number;
  note: string;
  createdAt: string; // ISO timestamp
  periodKey: PeriodKey;
}

/** Snapshot of a closed-out month, kept for history after a reset. */
export interface PeriodRecord {
  periodKey: PeriodKey;
  spentByCategory: Record<string, number>;
  limitsByCategory: Record<string, number>;
  closedAt: string;
}

export type BudgetStatus = "ok" | "approaching" | "exceeded";

export type NoticeType = "approaching" | "exceeded" | "reset";

export interface Notice {
  id: string;
  type: NoticeType;
  categoryId: string | null;
  message: string;
  createdAt: string;
  periodKey: PeriodKey;
}

export interface BudgetState {
  categories: BudgetCategory[];
  currentPeriod: PeriodKey;
  spentByCategory: Record<string, number>;
  expenses: Expense[];
  history: PeriodRecord[];
  notices: Notice[];
  /** Which (categoryId -> threshold) pairs already fired a notice this period, so we don't spam. */
  firedThresholds: string[];
}
