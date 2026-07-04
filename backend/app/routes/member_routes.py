from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.group import Group
from app.models.member import Member
from app.schemas.member_schema import MemberCreate, MemberResponse

router = APIRouter(prefix="/members", tags=["Members"])


@router.post("/", response_model=MemberResponse)
def create_member(payload: MemberCreate, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.id == payload.group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    existing_count = db.query(Member).filter(Member.group_id == payload.group_id).count()
    member = Member(
        id=str(uuid4()),
        group_id=payload.group_id,
        name=payload.name,
        accent_index=existing_count % 5,
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return member


@router.get("/", response_model=list[MemberResponse])
def get_members(group_id: str | None = None, db: Session = Depends(get_db)):
    query = db.query(Member)
    if group_id:
        query = query.filter(Member.group_id == group_id)
    return query.all()


@router.delete("/{member_id}", status_code=204)
def delete_member(member_id: str, db: Session = Depends(get_db)):
    member = db.query(Member).filter(Member.id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found")
    db.delete(member)
    db.commit()
    return None
