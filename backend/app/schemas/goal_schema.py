"""Schemas for the new Savings Goals feature."""
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class GoalCreate(BaseModel):
    name: str
    emoji: str = "\U0001F3AF"
    target_minor: int = Field(gt=0, description="Target amount in minor units (cents)")
    target_date: Optional[str] = Field(default=None, description="ISO date, e.g. 2026-12-31")


class ContributionCreate(BaseModel):
    amount_minor: int = Field(gt=0)
    note: str = ""


class GoalResponse(BaseModel):
    id: str
    name: str
    emoji: str
    target_minor: int
    saved_minor: int
    target_date: Optional[str]
    accent_index: int
    created_at: datetime
    progress_pct: float
    remaining_minor: int

    class Config:
        from_attributes = True


class ContributionResponse(BaseModel):
    id: int
    goal_id: str
    amount_minor: int
    note: str
    created_at: datetime

    class Config:
        from_attributes = True
