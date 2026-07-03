from pydantic import BaseModel

class MemberCreate(BaseModel):
    group_id: str
    name: str