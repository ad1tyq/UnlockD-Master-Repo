from sqlalchemy import Column,String,Integer

from app.database import Base

class ExpenseShare(Base):
    __tablename__ = "expense_shares"

    id = Column(Integer, primary_key=True,autoincrement=True)

    expense_id = Column(String,nullable=False)

    member_id = Column(String,nullable=False)

    share_minor = Column(Integer,nullable=False)