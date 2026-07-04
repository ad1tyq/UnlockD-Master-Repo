from uuid import uuid4

from app.models.transaction import Transaction
from app.models.account import Account


def transfer(db, request):
    sender = db.query(Account).filter(Account.id == request.from_account).first()
    receiver = db.query(Account).filter(Account.id == request.to_account).first()

    if sender is None or receiver is None:
        return {"error": "account_not_found"}

    if sender.balance < request.amount:
        return {"error": "insufficient_funds"}

    sender.balance -= request.amount
    receiver.balance += request.amount

    txn = Transaction(
        id=str(uuid4()),
        from_account=request.from_account,
        to_account=request.to_account,
        amount=request.amount,
        status="completed",
    )

    db.add(txn)
    db.commit()
    db.refresh(txn)

    return txn