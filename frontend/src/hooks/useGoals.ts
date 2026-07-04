import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import type { Goal, NewGoalInput } from "../types/goal";

/**
 * Savings Goals — the one feature in UnlockD that is genuinely backed by
 * the FastAPI + SQLite server rather than localStorage. Every call here
 * hits the real backend at API_BASE_URL (see lib/api.ts).
 *
 * If the backend isn't running, we surface that clearly in `serverStatus`
 * instead of silently failing, since this feature's whole point is to
 * demonstrate the frontend<->backend connection.
 */
export function useGoals() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [serverStatus, setServerStatus] = useState<"checking" | "online" | "offline">("checking");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get<Goal[]>("/goals/");
      setGoals(data);
      setServerStatus("online");
      setError(null);
    } catch (err) {
      setServerStatus("offline");
      setError(
        err instanceof ApiError
          ? err.message
          : "Can't reach the UnlockD backend. Is it running on localhost:8000?"
      );
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createGoal = useCallback(
    async (input: NewGoalInput) => {
      const goal = await api.post<Goal>("/goals/", input);
      setGoals((prev) => [goal, ...prev]);
      return goal;
    },
    []
  );

  const contribute = useCallback(
    async (goalId: string, amountMinor: number, note: string) => {
      const updated = await api.post<Goal>(`/goals/${goalId}/contribute`, {
        amount_minor: amountMinor,
        note,
      });
      setGoals((prev) => prev.map((g) => (g.id === goalId ? updated : g)));
      return updated;
    },
    []
  );

  const removeGoal = useCallback(async (goalId: string) => {
    await api.del(`/goals/${goalId}`);
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
  }, []);

  return {
    goals,
    serverStatus,
    error,
    refresh,
    createGoal,
    contribute,
    removeGoal,
  };
}
