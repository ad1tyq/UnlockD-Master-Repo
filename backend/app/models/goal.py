"""
NEW FEATURE: Savings Goals.

This is the one part of UnlockD whose data actually lives on the backend
(SQLite/Postgres via SQLAlchemy) instead of the browser's localStorage --
it's what proves the frontend and backend are really wired together.
"""
from datetime import datetime

from sqlalchemy import Column, String, Integer, DateTime

from app.database import Base


class Goal(Base):
    __tablename__ = "goals"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    emoji = Column(String, default="\U0001F3AF")  # target emoji
    target_minor = Column(Integer, nullable=False)
    saved_minor = Column(Integer, default=0)
    target_date = Column(String, nullable=True)  # ISO date string, optional
    accent_index = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)


class GoalContribution(Base):
    __tablename__ = "goal_contributions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    goal_id = Column(String, nullable=False)
    amount_minor = Column(Integer, nullable=False)
    note = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
