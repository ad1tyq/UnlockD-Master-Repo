from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class SettlementCreate(BaseModel):
    group_id: str
    from_id: str = Field(description="Member id who owes money")
    to_id: str = Field(description="Member id who is owed money")
    amount_minor: int = Field(gt=0)


class SettlementResponse(BaseModel):
    id: str
    group_id: str
    from_id: str
    to_id: str
    amount_minor: int
    status: str
    created_at: datetime
    paid_at: Optional[datetime] = None

    class Config:
        from_attributes = True
