from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.budget import Budget
from app.schemas.budget_schema import BudgetCreate, BudgetResponse, BudgetSpendUpdate
from app.services import budget_service

router = APIRouter(prefix="/budgets", tags=["Budgets"])


@router.post("/", response_model=BudgetResponse)
def create_budget(payload: BudgetCreate, db: Session = Depends(get_db)):
    budget = budget_service.create_budget(db, payload)
    return budget_service.to_response_dict(budget)


@router.get("/", response_model=list[BudgetResponse])
def get_budgets(month: str | None = None, db: Session = Depends(get_db)):
    query = db.query(Budget)
    if month:
        query = query.filter(Budget.month == month)
    budgets = query.all()
    return [budget_service.to_response_dict(b) for b in budgets]


@router.post("/{budget_id}/spend", response_model=BudgetResponse)
def add_spend(budget_id: int, payload: BudgetSpendUpdate, db: Session = Depends(get_db)):
    budget = db.query(Budget).filter(Budget.id == budget_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    budget = budget_service.add_spend(db, budget, payload.amount)
    return budget_service.to_response_dict(budget)


@router.delete("/{budget_id}", status_code=204)
def delete_budget(budget_id: int, db: Session = Depends(get_db)):
    budget = db.query(Budget).filter(Budget.id == budget_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    db.delete(budget)
    db.commit()
    return None
