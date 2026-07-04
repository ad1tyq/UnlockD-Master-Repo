from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class ExpenseCreate(BaseModel):
    group_id: str
    description: str
    amount_minor: int = Field(gt=0, description="Amount in minor units (cents)")
    payer_id: str
    split_type: str = "equal"
    participant_ids: List[str] = Field(
        default_factory=list,
        description="Members the expense is split across. Defaults to just the payer.",
    )
    custom_shares_minor: Optional[Dict[str, int]] = Field(
        default=None,
        description="Only used when split_type == 'custom'. Maps member_id -> share_minor.",
    )


class ExpenseShareResponse(BaseModel):
    member_id: str
    share_minor: int

    class Config:
        from_attributes = True


class ExpenseResponse(BaseModel):
    id: str
    group_id: str
    description: str
    amount_minor: int
    payer_id: str
    split_type: str
    created_at: datetime
    shares: List[ExpenseShareResponse] = []

    class Config:
        from_attributes = True
