from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.account import Account
from app.models.transaction import Transaction
from app.schemas.transaction_schema import AccountResponse, TransactionResponse, TransferRequest
from app.services import transaction_service

router = APIRouter(prefix="/transactions", tags=["Transactions"])


@router.get("/", response_model=list[TransactionResponse])
def get_transactions(db: Session = Depends(get_db)):
    return db.query(Transaction).order_by(Transaction.created_at.desc()).all()


@router.post("/transfer")
def transfer(payload: TransferRequest, db: Session = Depends(get_db)):
    result = transaction_service.transfer(db, payload)
    if isinstance(result, dict) and "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    return result


@router.get("/accounts", response_model=list[AccountResponse])
def get_accounts(db: Session = Depends(get_db)):
    return db.query(Account).all()


@router.post("/accounts", response_model=AccountResponse)
def create_account(name: str, opening_balance: float = 0, db: Session = Depends(get_db)):
    account = Account(id=str(uuid4()), name=name, balance=opening_balance)
    db.add(account)
    db.commit()
    db.refresh(account)
    return account
