from sqlalchemy import Column,String,Integer

from app.database import Base

class Member(Base):
    __tablename__ = "members"

    id = Column(String, primary_key=True)

    group_id = Column(String)

    name = Column(String)

    accent_index = Column(Integer)