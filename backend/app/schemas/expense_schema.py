from pydantic import BaseModel

class ExpenseCreate(BaseModel):
    group_id: str
    paid_by: str
    description: str
    amount: float