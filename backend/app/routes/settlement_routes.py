from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from uuid import uuid4

from app.database import get_db
from app.models.settlement import Settlement
from app.schemas.settlement_schema import SettlementCreate

router = APIRouter(
    prefix="/settlements",
    tags=["Settlements"]
)

@router.post("/")
def create_settlement(
    payload: SettlementCreate,
    db: Session = Depends(get_db)
):
    settlement = Settlement(
        id=str(uuid4()),
        from_member=payload.from_member,
        to_member=payload.to_member,
        amount=payload.amount,
        status="pending"
    )

    db.add(settlement)
    db.commit()
    db.refresh(settlement)

    return settlement


@router.get("/")
def get_settlements(db: Session = Depends(get_db)):
    return db.query(Settlement).all()
    