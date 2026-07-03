from sqlalchemy import Column,String,Integer,DateTime

from app.database import Base

class Settlement(Base):
    __tablename__ = "settlements"

    id = Column(String, primary_key=True)

    group_id = Column(String)

    from_id = Column(String)

    to_id = Column(String)

    amount_minor = Column(Integer)

    status = Column(String)

    created_at = Column(DateTime)

    paid_at = Column(DateTime)