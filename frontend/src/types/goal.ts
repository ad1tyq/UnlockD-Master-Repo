// Types for the Savings Goals feature.
// This is the one slice of UnlockD backed by the real FastAPI + SQLite
// backend instead of localStorage — these shapes mirror
// backend/app/schemas/goal_schema.py exactly.

export interface Goal {
  id: string;
  name: string;
  emoji: string;
  target_minor: number;
  saved_minor: number;
  target_date: string | null;
  accent_index: number;
  created_at: string;
  progress_pct: number;
  remaining_minor: number;
}

export interface GoalContribution {
  id: number;
  goal_id: string;
  amount_minor: number;
  note: string;
  created_at: string;
}

export interface NewGoalInput {
  name: string;
  emoji: string;
  target_minor: number;
  target_date?: string | null;
}
