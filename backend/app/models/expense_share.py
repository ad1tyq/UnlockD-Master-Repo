from sqlalchemy import Column,String,Integer

from app.database import Base

class ExpenseShare(Base):
    __tablename__ = "expense_shares"

    id = Column(Integer, primary_key=True)

    expense_id = Column(String)

    member_id = Column(String)

    share_minor = Column(Integer)