from pydantic import BaseModel,Field


class BudgetCreate(BaseModel):
    category: str
    limit: float = Field(gt=0)
    month: str = Field(description="Period key, e.g. '2026-07'")


class BudgetResponse(BaseModel):
    id: int
    category: str
    limit: float
    spent: float
    remaining: float
    utilization: float

    class Config:
        from_attributes = True

class BudgetSpendUpdate(BaseModel):
    amount: float = Field(gt=0, description="Amount to add to 'spent' for this budget")