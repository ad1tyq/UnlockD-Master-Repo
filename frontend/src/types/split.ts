export interface Member {
  id: string;
  name: string;
  accentIndex: number;
}

export interface Group {
  id: string;
  name: string;
  members: Member[];
  createdAt: string;
}

export type SplitType = "equal" | "custom";

export interface SharedExpense {
  id: string;
  groupId: string;
  description: string;
  amountMinor: number;
  payerId: string;
  splitType: SplitType;
  participantIds: string[];
  /** Amount (minor units) each participant owes for this expense. Always sums to amountMinor. */
  shares: Record<string, number>;
  createdAt: string;
}

export type SettlementStatus = "pending" | "paid";

export interface SettlementRecord {
  id: string;
  groupId: string;
  fromId: string; // owes money
  toId: string; // is owed money
  amountMinor: number;
  status: SettlementStatus;
  createdAt: string;
  paidAt: string | null;
}

/** A single member's net position within a group: positive = owed to them, negative = they owe. */
export interface Balance {
  memberId: string;
  paidMinor: number;
  owedMinor: number;
  netMinor: number;
}
