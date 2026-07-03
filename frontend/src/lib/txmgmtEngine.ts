import type {
  Account,
  Currency,
  ManagedTransaction,
  TxFilters,
} from "../types/txmgmt";

export function makeId(): string {
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 9)
  ).toUpperCase();
}

const CURRENCY_SYMBOL: Record<Currency, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
};

export function formatMinor(minor: number, currency: Currency): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100).toLocaleString();
  const cents = (abs % 100).toString().padStart(2, "0");
  return `${sign}${CURRENCY_SYMBOL[currency]}${whole}.${cents}`;
}

export function parseMajorToMinor(input: string): number | null {
  const trimmed = input.trim().replace(/,/g, "");
  if (!trimmed) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function applyFilters(
  txns: ManagedTransaction[],
  filters: TxFilters
): ManagedTransaction[] {
  const q = filters.search.trim().toLowerCase();
  const min = parseMajorToMinor(filters.amountMin);
  const max = parseMajorToMinor(filters.amountMax);

  return txns.filter((t) => {
    if (q) {
      const hay = `${t.description} ${t.merchant}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.accountId !== "all" && t.accountId !== filters.accountId)
      return false;
    if (filters.category !== "all" && t.category !== filters.category)
      return false;
    if (filters.dateFrom && t.date < filters.dateFrom) return false;
    if (filters.dateTo && t.date > filters.dateTo) return false;
    const absMinor = Math.abs(t.amountMinor);
    if (min !== null && absMinor < min) return false;
    if (max !== null && absMinor > max) return false;
    return true;
  });
}

/** Build a CSV export of the given transactions. */
export function toCSV(
  txns: ManagedTransaction[],
  accountsById: Record<string, Account>
): string {
  const headers = [
    "id",
    "date",
    "merchant",
    "description",
    "category",
    "account",
    "amount",
    "currency",
  ];
  const escape = (v: string) => {
    if (/[",\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
    return v;
  };
  const rows = txns.map((t) => {
    const amount = (t.amountMinor / 100).toFixed(2);
    return [
      t.id,
      t.date,
      t.merchant,
      t.description,
      t.category,
      accountsById[t.accountId]?.name ?? t.accountId,
      amount,
      t.currency,
    ]
      .map((s) => escape(String(s)))
      .join(",");
  });
  return [headers.join(","), ...rows].join("\n");
}

export function downloadCSV(filename: string, csv: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
