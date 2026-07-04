from sqlalchemy import Column, String, Integer, DateTime, Date
from datetime import datetime

from app.database import Base


class TxMgmtTransaction(Base):
    __tablename__ = "txmgmt_transactions"

    id = Column(String, primary_key=True)

    account_id = Column(String, nullable=False)

    merchant = Column(String, nullable=False)

    description = Column(String)

    category = Column(String, nullable=False)

    amount_minor = Column(Integer, nullable=False)

    currency = Column(String, default="USD")

    date = Column(Date)

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )

    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )