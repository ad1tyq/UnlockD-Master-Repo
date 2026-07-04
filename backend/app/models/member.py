from sqlalchemy import Column,String,Integer

from app.database import Base

class Member(Base):
    __tablename__ = "members"

    id = Column(String, primary_key=True)

    group_id = Column(String,nullable=False)

    name = Column(String,nullable=False)

    accent_index = Column(Integer,default=0)