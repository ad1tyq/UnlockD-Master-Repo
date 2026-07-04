import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Group,
  Member,
  SettlementRecord,
  SharedExpense,
  SplitType,
} from "../types/split";
import { computeBalances, computeEqualShares, simplifyDebts } from "../lib/splitEngine";
import { makeId } from "../lib/ledgerEngine";

const STORAGE_KEY = "splitgroups:v1";

interface SplitState {
  groups: Group[];
  expenses: SharedExpense[];
  settlements: SettlementRecord[];
  activeGroupId: string;
}

function makeMember(name: string, accentIndex: number): Member {
  return { id: makeId("member"), name, accentIndex };
}

function seedState(): SplitState {
  const alice = makeMember("Alice", 0);
  const ben = makeMember("Ben", 1);
  const chloe = makeMember("Chloe", 2);
  const dev = makeMember("Dev", 3);

  const group: Group = {
    id: makeId("group"),
    name: "Goa Trip",
    members: [alice, ben, chloe, dev],
    createdAt: new Date().toISOString(),
  };

  const now = new Date();
  const dinner: SharedExpense = {
    id: makeId("exp"),
    groupId: group.id,
    description: "Beach shack dinner",
    amountMinor: 480_000,
    payerId: alice.id,
    splitType: "equal",
    participantIds: [alice.id, ben.id, chloe.id, dev.id],
    shares: computeEqualShares(480_000, [alice.id, ben.id, chloe.id, dev.id]),
    createdAt: now.toISOString(),
  };
  const cab: SharedExpense = {
    id: makeId("exp"),
    groupId: group.id,
    description: "Airport cab",
    amountMinor: 120_000,
    payerId: ben.id,
    splitType: "equal",
    participantIds: [alice.id, ben.id, chloe.id],
    shares: computeEqualShares(120_000, [alice.id, ben.id, chloe.id]),
    createdAt: now.toISOString(),
  };

  return {
    groups: [group],
    expenses: [dinner, cab],
    settlements: [],
    activeGroupId: group.id,
  };
}

function loadState(): SplitState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SplitState;
      if (parsed.groups && parsed.expenses && parsed.activeGroupId) return parsed;
    }
  } catch {
    // corrupt/blocked storage — fall back to a fresh seed
  }
  return seedState();
}

export function useSplitGroups() {
  const initial = useRef<SplitState>(loadState());
  const [state, setState] = useState<SplitState>(initial.current);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const setActiveGroup = useCallback((groupId: string) => {
    setState((prev) => ({ ...prev, activeGroupId: groupId }));
  }, []);

  const createGroup = useCallback((name: string, memberNames: string[]) => {
    setState((prev) => {
      const members = memberNames
        .map((n) => n.trim())
        .filter(Boolean)
        .map((n, i) => makeMember(n, i % 5));
      const group: Group = {
        id: makeId("group"),
        name: name.trim() || "Untitled group",
        members,
        createdAt: new Date().toISOString(),
      };
      return { ...prev, groups: [...prev.groups, group], activeGroupId: group.id };
    });
  }, []);

  const addMember = useCallback((groupId: string, name: string) => {
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId
          ? { ...g, members: [...g.members, makeMember(name.trim(), g.members.length % 5)] }
          : g
      ),
    }));
  }, []);

  const removeMember = useCallback((groupId: string, memberId: string) => {
    setState((prev) => {
      const referenced = prev.expenses.some(
        (e) => e.groupId === groupId && (e.payerId === memberId || memberId in e.shares)
      );
      if (referenced) return prev; // don't let a member with history vanish silently
      return {
        ...prev,
        groups: prev.groups.map((g) =>
          g.id === groupId ? { ...g, members: g.members.filter((m) => m.id !== memberId) } : g
        ),
      };
    });
  }, []);

  const addExpense = useCallback(
    (input: {
      groupId: string;
      description: string;
      amountMinor: number;
      payerId: string;
      splitType: SplitType;
      participantIds: string[];
      customShares?: Record<string, number>;
    }) => {
      setState((prev) => {
        const shares =
          input.splitType === "equal"
            ? computeEqualShares(input.amountMinor, input.participantIds)
            : input.customShares ?? {};

        const expense: SharedExpense = {
          id: makeId("exp"),
          groupId: input.groupId,
          description: input.description.trim() || "Untitled expense",
          amountMinor: input.amountMinor,
          payerId: input.payerId,
          splitType: input.splitType,
          participantIds: input.participantIds,
          shares,
          createdAt: new Date().toISOString(),
        };
        return { ...prev, expenses: [expense, ...prev.expenses] };
      });
    },
    []
  );

  /**
   * Recomputes the optimized settlement plan for a group: clears any
   * still-pending suggestions (they're regenerable), folds in whatever has
   * already been marked paid, and proposes a fresh minimum-transaction set
   * for whatever remains outstanding.
   */
  const generateSettlementPlan = useCallback((groupId: string) => {
    setState((prev) => {
      const group = prev.groups.find((g) => g.id === groupId);
      if (!group) return prev;

      const groupExpenses = prev.expenses.filter((e) => e.groupId === groupId);
      const keptSettlements = prev.settlements.filter(
        (s) => s.groupId !== groupId || s.status === "paid"
      );
      const paidOnly = keptSettlements.filter((s) => s.groupId === groupId);

      const balances = computeBalances(group.members, groupExpenses, paidOnly);
      const proposals = simplifyDebts(balances);

      const now = new Date().toISOString();
      const newPending: SettlementRecord[] = proposals.map((p) => ({
        id: makeId("settle"),
        groupId,
        fromId: p.fromId,
        toId: p.toId,
        amountMinor: p.amountMinor,
        status: "pending",
        createdAt: now,
        paidAt: null,
      }));

      return { ...prev, settlements: [...keptSettlements, ...newPending] };
    });
  }, []);

  const markSettlementPaid = useCallback((settlementId: string) => {
    setState((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === settlementId ? { ...s, status: "paid", paidAt: new Date().toISOString() } : s
      ),
    }));
  }, []);

  const resetAll = useCallback(() => {
    setState(seedState());
  }, []);

  const activeGroup = state.groups.find((g) => g.id === state.activeGroupId) ?? state.groups[0];

  return {
    groups: state.groups,
    activeGroup,
    expenses: state.expenses.filter((e) => e.groupId === activeGroup?.id),
    settlements: state.settlements.filter((s) => s.groupId === activeGroup?.id),
    setActiveGroup,
    createGroup,
    addMember,
    removeMember,
    addExpense,
    generateSettlementPlan,
    markSettlementPaid,
    resetAll,
  };
}
