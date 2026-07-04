"""Business logic for the new Savings Goals feature."""
from datetime import datetime
from uuid import uuid4

from app.models.goal import Goal, GoalContribution


def to_response_dict(goal: Goal) -> dict:
    progress_pct = (goal.saved_minor / goal.target_minor * 100) if goal.target_minor else 0
    remaining_minor = max(goal.target_minor - goal.saved_minor, 0)
    return {
        "id": goal.id,
        "name": goal.name,
        "emoji": goal.emoji,
        "target_minor": goal.target_minor,
        "saved_minor": goal.saved_minor,
        "target_date": goal.target_date,
        "accent_index": goal.accent_index,
        "created_at": goal.created_at,
        "progress_pct": min(progress_pct, 100.0),
        "remaining_minor": remaining_minor,
    }


def create_goal(db, payload, accent_index: int) -> Goal:
    goal = Goal(
        id=str(uuid4()),
        name=payload.name.strip() or "Untitled goal",
        emoji=payload.emoji or "\U0001F3AF",
        target_minor=payload.target_minor,
        saved_minor=0,
        target_date=payload.target_date,
        accent_index=accent_index,
        created_at=datetime.utcnow(),
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return goal


def add_contribution(db, goal: Goal, payload) -> GoalContribution:
    contribution = GoalContribution(
        goal_id=goal.id,
        amount_minor=payload.amount_minor,
        note=payload.note.strip(),
        created_at=datetime.utcnow(),
    )
    goal.saved_minor = (goal.saved_minor or 0) + payload.amount_minor
    db.add(contribution)
    db.commit()
    db.refresh(contribution)
    db.refresh(goal)
    return contribution
