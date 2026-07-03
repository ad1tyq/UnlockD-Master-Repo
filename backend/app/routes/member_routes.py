from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from uuid import uuid4

from app.database import get_db
from app.models.member import Member
from app.schemas.member_schema import MemberCreate

router = APIRouter(
    prefix="/members",
    tags=["Members"]
)

@router.post("/")
def create_member(
    payload: MemberCreate,
    db: Session = Depends(get_db)
):
    member = Member(
        id=str(uuid4()),
        group_id=payload.group_id,
        name=payload.name
    )

    db.add(member)
    db.commit()
    db.refresh(member)

    return member


@router.get("/")
def get_members(db: Session = Depends(get_db)):
    return db.query(Member).all()