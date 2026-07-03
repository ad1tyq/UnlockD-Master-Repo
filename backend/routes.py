from decimal import Decimal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

import db

router = APIRouter()


class TransactionCreate(BaseModel):
    from_account_id: int
    to_account_id: int
    amount: Decimal = Field(gt=0)
    idempotency_key: str


@router.post("/transactions")
def create_transaction(payload: TransactionCreate):
    try:
        return db.execute_transfer(
            payload.from_account_id,
            payload.to_account_id,
            payload.amount,
            payload.idempotency_key,
        )
    except db.InsufficientFundsError as e:
        raise HTTPException(status_code=402, detail=str(e))
    except Exception:
        raise HTTPException(status_code=500, detail="Transaction failed")


@router.get("/accounts")
def get_accounts():
    return db.list_accounts()


@router.get("/transactions")
def get_transactions(account_id: int | None = None):
    return db.list_transactions(account_id)
