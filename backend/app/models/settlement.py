from datetime import datetime

from sqlalchemy import Column, String, Integer, DateTime

from app.database import Base


class Settlement(Base):
    __tablename__ = "settlements"

    id = Column(String, primary_key=True)
    group_id = Column(String, nullable=False)
    from_id = Column(String, nullable=False)
    to_id = Column(String, nullable=False)
    amount_minor = Column(Integer, nullable=False)
    status = Column(String, default="pending")
    created_at = Column(DateTime, default=datetime.utcnow)
    paid_at = Column(DateTime, nullable=True)
