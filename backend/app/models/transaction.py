from sqlalchemy import Column, String, Float, DateTime
from datetime import datetime
from app.database import Base

class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(String, primary_key=True)

    from_account = Column(String,nullable=False)
    to_account = Column(String,nullable=False)

    amount = Column(Float,nullable=False)

    status = Column(String,default="completed")

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )