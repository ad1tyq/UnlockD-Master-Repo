from pydantic import BaseModel
from typing import Optional
from datetime import date


class TxMgmtAccountResponse(BaseModel):
    id: str
    name: str

    class Config:
        from_attributes = True


class TxMgmtTransactionCreate(BaseModel):
    account_id: str
    merchant: str
    description: Optional[str] = None
    category: str
    amount_minor: int
    currency: str = "USD"
    date: date


class TxMgmtTransactionUpdate(BaseModel):
    merchant: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    amount_minor: Optional[int] = None


class TxMgmtTransactionResponse(BaseModel):
    id: str
    account_id: str
    merchant: str
    description: Optional[str]
    category: str
    amount_minor: int
    currency: str

    class Config:
        from_attributes = True