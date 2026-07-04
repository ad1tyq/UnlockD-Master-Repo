from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db

from app.services.analytics_service import (
    get_stats,
    category_breakdown,
    recurring_expenses
)

router = APIRouter(
    prefix="/analytics",
    tags=["Analytics"]
)


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    return get_stats(db)


@router.get("/categories")
def categories(db: Session = Depends(get_db)):
    return category_breakdown(db)


@router.get("/recurring")
def recurring(db: Session = Depends(get_db)):
    return recurring_expenses(db)