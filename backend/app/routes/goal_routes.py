"""
Routes for the NEW Savings Goals feature.

This is the endpoint the frontend's Goals tab actually calls over HTTP --
the concrete proof that backend and frontend are wired together.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.goal import Goal
from app.schemas.goal_schema import ContributionCreate, GoalCreate, GoalResponse
from app.services import goal_service

router = APIRouter(prefix="/goals", tags=["Goals"])


@router.get("/", response_model=list[GoalResponse])
def list_goals(db: Session = Depends(get_db)):
    goals = db.query(Goal).order_by(Goal.created_at.desc()).all()
    return [goal_service.to_response_dict(g) for g in goals]


@router.post("/", response_model=GoalResponse)
def create_goal(payload: GoalCreate, db: Session = Depends(get_db)):
    existing_count = db.query(Goal).count()
    goal = goal_service.create_goal(db, payload, accent_index=existing_count % 5)
    return goal_service.to_response_dict(goal)


@router.get("/{goal_id}", response_model=GoalResponse)
def get_goal(goal_id: str, db: Session = Depends(get_db)):
    goal = db.query(Goal).filter(Goal.id == goal_id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    return goal_service.to_response_dict(goal)


@router.post("/{goal_id}/contribute", response_model=GoalResponse)
def contribute(goal_id: str, payload: ContributionCreate, db: Session = Depends(get_db)):
    goal = db.query(Goal).filter(Goal.id == goal_id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    goal_service.add_contribution(db, goal, payload)
    return goal_service.to_response_dict(goal)


@router.delete("/{goal_id}", status_code=204)
def delete_goal(goal_id: str, db: Session = Depends(get_db)):
    goal = db.query(Goal).filter(Goal.id == goal_id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    db.delete(goal)
    db.commit()
    return None
