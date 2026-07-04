import uuid

from sqlalchemy.orm import Session

from app.models.txmgmt_account import TxMgmtAccount
from app.models.txmgmt_transaction import TxMgmtTransaction


DEFAULT_ACCOUNTS = [
    "Checking",
    "Savings",
    "Credit Card"
]


def seed_accounts(db: Session):
    count = db.query(TxMgmtAccount).count()

    if count == 0:
        for name in DEFAULT_ACCOUNTS:
            db.add(
                TxMgmtAccount(
                    id=str(uuid.uuid4()),
                    name=name
                )
            )

        db.commit()


def get_accounts(db: Session):
    seed_accounts(db)
    return db.query(TxMgmtAccount).all()


def get_transactions(db: Session):
    return db.query(TxMgmtTransaction).all()


def create_transaction(db: Session, data):
    tx = TxMgmtTransaction(
        id=str(uuid.uuid4()),
        **data.model_dump()
    )

    db.add(tx)
    db.commit()
    db.refresh(tx)

    return tx


def delete_transaction(db: Session, tx_id: str):
    tx = db.query(TxMgmtTransaction).filter(
        TxMgmtTransaction.id == tx_id
    ).first()

    if tx:
        db.delete(tx)
        db.commit()

    return tx