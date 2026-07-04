from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models.txmgmt_transaction import TxMgmtTransaction


def get_stats(db: Session):

    total = db.query(
        func.sum(TxMgmtTransaction.amount_minor)
    ).scalar() or 0

    count = db.query(
        TxMgmtTransaction
    ).count()

    return {
        "total_spend": total,
        "transaction_count": count
    }


def category_breakdown(db: Session):

    rows = db.query(
        TxMgmtTransaction.category,
        func.sum(
            TxMgmtTransaction.amount_minor
        )
    ).group_by(
        TxMgmtTransaction.category
    ).all()

    return [
        {
            "category": r[0],
            "amount": r[1]
        }
        for r in rows
    ]


def recurring_expenses(db: Session):

    rows = db.query(
        TxMgmtTransaction.merchant,
        func.count(
            TxMgmtTransaction.id
        )
    ).group_by(
        TxMgmtTransaction.merchant
    ).having(
        func.count(
            TxMgmtTransaction.id
        ) > 1
    ).all()

    return [
        {
            "merchant": r[0],
            "occurrences": r[1]
        }
        for r in rows
    ]