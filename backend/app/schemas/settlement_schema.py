from pydantic import BaseModel

class SettlementCreate(BaseModel):
    from_member: str
    to_member: str
    amount: float