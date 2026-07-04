export type Currency = "USD" | "EUR" | "GBP" | "INR";

export type TxCategory =
  | "groceries"
  | "dining"
  | "transport"
  | "utilities"
  | "rent"
  | "salary"
  | "shopping"
  | "entertainment"
  | "health"
  | "transfer"
  | "other";

export const CATEGORIES: TxCategory[] = [
  "groceries",
  "dining",
  "transport",
  "utilities",
  "rent",
  "salary",
  "shopping",
  "entertainment",
  "health",
  "transfer",
  "other",
];

export interface Account {
  id: string;
  name: string;
}

export interface ManagedTransaction {
  id: string;
  accountId: string;
  merchant: string;
  description: string;
  category: TxCategory;
  /** minor units (cents) — negative = expense, positive = income */
  amountMinor: number;
  currency: Currency;
  /** ISO date string (YYYY-MM-DD) */
  date: string;
  createdAt: string;
  updatedAt: string;
}

export interface TxFilters {
  search: string;
  accountId: string | "all";
  category: TxCategory | "all";
  dateFrom: string; // "" = none
  dateTo: string;
  amountMin: string; // major units, string for input control
  amountMax: string;
}

export const EMPTY_FILTERS: TxFilters = {
  search: "",
  accountId: "all",
  category: "all",
  dateFrom: "",
  dateTo: "",
  amountMin: "",
  amountMax: "",
};
