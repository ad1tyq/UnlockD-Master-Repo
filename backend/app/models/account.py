from sqlalchemy import Column, String, Float
from app.database import Base

class Account(Base):
    __tablename__ = "accounts"

    id = Column(String, primary_key=True)
    name = Column(String,nullable=False)
    balance = Column(Float,default=0)