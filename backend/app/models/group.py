from datetime import datetime
from sqlalchemy import Column, String, DateTime
from app.database import Base

class Group(Base):
    __tablename__ = "groups"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    created_at = Column(DateTime,default=datetime.utcnow)