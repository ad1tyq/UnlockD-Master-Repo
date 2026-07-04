from datetime import datetime

from pydantic import BaseModel, Field


class TransferRequest(BaseModel):
    from_account: str
    to_account: str
    amount: float = Field(gt=0)


class TransactionResponse(BaseModel):
    id: str
    from_account: str
    to_account: str
    amount: float
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class AccountResponse(BaseModel):
    id: str
    name: str
    balance: float

    class Config:
        from_attributes = True