from uuid import uuid4
from datetime import datetime

from app.models.settlement import Settlement


def create_settlement(db, payload) -> Settlement:
    settlement = Settlement(
        id=str(uuid4()),
        group_id=payload.group_id,
        from_id=payload.from_id,
        to_id=payload.to_id,
        amount_minor=payload.amount_minor,
        status="pending",
        created_at=datetime.utcnow(),
    )
    db.add(settlement)
    db.commit()
    db.refresh(settlement)
    return settlement


def mark_paid(db, settlement: Settlement) -> Settlement:
    settlement.status = "paid"
    settlement.paid_at = datetime.utcnow()
    db.commit()
    db.refresh(settlement)
    return settlement
