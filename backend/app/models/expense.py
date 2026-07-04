from datetime import datetime
from sqlalchemy import Column,String,Integer,DateTime

from app.database import Base

class Expense(Base):
    __tablename__ = "expenses"

    id = Column(String, primary_key=True)

    group_id = Column(String,nullable=False)

    description = Column(String,nullable=False)

    amount_minor = Column(Integer,nullable=False)

    payer_id = Column(String,nullable=False)

    split_type = Column(String,default="equal")

    created_at = Column(DateTime,default=datetime.utcnow)