from fastapi import APIRouter
from app.schemas.budget_schema import BudgetCreate

router = APIRouter(
    prefix="/budgets",
    tags=["Budgets"]
)


@router.post("/")
def create_budget(
    payload: BudgetCreate
):
    return {
        "message": "Budget created",
        "data": payload
    }