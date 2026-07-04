from pydantic import BaseModel

class MemberCreate(BaseModel):
    group_id: str
    name: str

class MemberResponse(BaseModel):
    id: str
    group_id: str
    name: str
    accent_index: int

    class Config:
        from_attributes = True