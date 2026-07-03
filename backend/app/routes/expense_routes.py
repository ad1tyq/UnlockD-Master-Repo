from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from uuid import uuid4

from app.database import get_db
from app.models.expense import Expense
from app.schemas.expense_schema import ExpenseCreate

router = APIRouter(
    prefix="/expenses",
    tags=["Expenses"]
)

@router.post("/")
def create_expense(
    payload: ExpenseCreate,
    db: Session = Depends(get_db)
):
    expense = Expense(
        id=str(uuid4()),
        group_id=payload.group_id,
        paid_by=payload.paid_by,
        description=payload.description,
        amount=payload.amount
    )

    db.add(expense)
    db.commit()
    db.refresh(expense)

    return expense


@router.get("/")
def get_expenses(db: Session = Depends(get_db)):
    return db.query(Expense).all()