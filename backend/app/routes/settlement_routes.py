from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.settlement import Settlement
from app.schemas.settlement_schema import SettlementCreate, SettlementResponse
from app.services import settlement_service

router = APIRouter(prefix="/settlements", tags=["Settlements"])


@router.post("/", response_model=SettlementResponse)
def create_settlement(payload: SettlementCreate, db: Session = Depends(get_db)):
    return settlement_service.create_settlement(db, payload)


@router.get("/", response_model=list[SettlementResponse])
def get_settlements(group_id: str | None = None, db: Session = Depends(get_db)):
    query = db.query(Settlement)
    if group_id:
        query = query.filter(Settlement.group_id == group_id)
    return query.order_by(Settlement.created_at.desc()).all()


@router.post("/{settlement_id}/pay", response_model=SettlementResponse)
def pay_settlement(settlement_id: str, db: Session = Depends(get_db)):
    settlement = db.query(Settlement).filter(Settlement.id == settlement_id).first()
    if not settlement:
        raise HTTPException(status_code=404, detail="Settlement not found")
    return settlement_service.mark_paid(db, settlement)
