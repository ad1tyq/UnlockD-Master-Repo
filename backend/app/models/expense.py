from sqlalchemy import Column,String,Integer,DateTime

from app.database import Base

class Expense(Base):
    __tablename__ = "expenses"

    id = Column(String, primary_key=True)

    group_id = Column(String)

    description = Column(String)

    amount_minor = Column(Integer)

    payer_id = Column(String)

    split_type = Column(String)

    created_at = Column(DateTime)