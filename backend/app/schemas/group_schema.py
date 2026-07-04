from datetime import datetime
from pydantic import BaseModel

class GroupCreate(BaseModel):
    name: str

class GroupResponse(BaseModel):
    id: str
    name: str
    created_at: datetime

    class Config:
        from_attributes = True