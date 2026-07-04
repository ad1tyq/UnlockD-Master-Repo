from datetime import datetime
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.expense import Expense
from app.models.expense_share import ExpenseShare
from app.schemas.expense_schema import ExpenseCreate, ExpenseResponse

router = APIRouter(prefix="/expenses", tags=["Expenses"])


def _compute_shares(amount_minor: int, participant_ids: list[str]) -> dict[str, int]:
    """Split amount_minor evenly, handing the rounding remainder to the
    first participant so shares always sum exactly to amount_minor."""
    n = len(participant_ids)
    base = amount_minor // n
    remainder = amount_minor - base * n
    shares: dict[str, int] = {}
    for i, member_id in enumerate(participant_ids):
        shares[member_id] = base + (remainder if i == 0 else 0)
    return shares


@router.post("/", response_model=ExpenseResponse)
def create_expense(payload: ExpenseCreate, db: Session = Depends(get_db)):
    participants = payload.participant_ids or [payload.payer_id]

    if payload.split_type == "custom":
        if not payload.custom_shares_minor:
            raise HTTPException(status_code=400, detail="custom_shares_minor is required for custom splits")
        shares_map = payload.custom_shares_minor
        if sum(shares_map.values()) != payload.amount_minor:
            raise HTTPException(status_code=400, detail="custom shares must sum to amount_minor")
    else:
        shares_map = _compute_shares(payload.amount_minor, participants)

    expense = Expense(
        id=str(uuid4()),
        group_id=payload.group_id,
        description=payload.description,
        amount_minor=payload.amount_minor,
        payer_id=payload.payer_id,
        split_type=payload.split_type,
        created_at=datetime.utcnow(),
    )
    db.add(expense)
    db.flush()  # get expense.id available for the shares below

    for member_id, share_minor in shares_map.items():
        db.add(ExpenseShare(expense_id=expense.id, member_id=member_id, share_minor=share_minor))

    db.commit()
    db.refresh(expense)

    expense.shares = db.query(ExpenseShare).filter(ExpenseShare.expense_id == expense.id).all()
    return expense


@router.get("/", response_model=list[ExpenseResponse])
def get_expenses(group_id: str | None = None, db: Session = Depends(get_db)):
    query = db.query(Expense)
    if group_id:
        query = query.filter(Expense.group_id == group_id)
    expenses = query.order_by(Expense.created_at.desc()).all()
    for e in expenses:
        e.shares = db.query(ExpenseShare).filter(ExpenseShare.expense_id == e.id).all()
    return expenses


@router.delete("/{expense_id}", status_code=204)
def delete_expense(expense_id: str, db: Session = Depends(get_db)):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    db.query(ExpenseShare).filter(ExpenseShare.expense_id == expense_id).delete()
    db.delete(expense)
    db.commit()
    return None
