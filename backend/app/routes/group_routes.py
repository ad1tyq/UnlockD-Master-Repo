from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from uuid import uuid4
from datetime import datetime

from app.database import get_db
from app.models.group import Group

router = APIRouter(
    prefix="/groups",
    tags=["Groups"]
)


@router.post("/")
def create_group(
    name: str,
    db: Session = Depends(get_db)
):
    group = Group(
        id=str(uuid4()),
        name=name,
        created_at=datetime.utcnow()
    )

    db.add(group)
    db.commit()
    db.refresh(group)

    return {
        "message": "Group created successfully",
        "group": group
    }


@router.get("/")
def get_groups(
    db: Session = Depends(get_db)
):
    groups = db.query(Group).all()

    return {
        "count": len(groups),
        "groups": groups
    }


@router.get("/{group_id}")
def get_group(
    group_id: str,
    db: Session = Depends(get_db)
):
    group = (
        db.query(Group)
        .filter(Group.id == group_id)
        .first()
    )

    if not group:
        raise HTTPException(
            status_code=404,
            detail="Group not found"
        )

    return group