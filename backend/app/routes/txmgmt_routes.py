from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.txmgmt_schema import (
    TxMgmtTransactionCreate
)

from app.services.txmgmt_service import (
    get_accounts,
    get_transactions,
    create_transaction,
    delete_transaction
)

router = APIRouter(
    prefix="/txmgmt",
    tags=["Transaction Management"]
)


@router.get("/accounts")
def accounts(db: Session = Depends(get_db)):
    return get_accounts(db)


@router.get("/transactions")
def transactions(db: Session = Depends(get_db)):
    return get_transactions(db)


@router.post("/transactions")
def create(
    payload: TxMgmtTransactionCreate,
    db: Session = Depends(get_db)
):
    return create_transaction(db, payload)


@router.delete("/transactions/{tx_id}")
def remove(
    tx_id: str,
    db: Session = Depends(get_db)
):
    return delete_transaction(db, tx_id)