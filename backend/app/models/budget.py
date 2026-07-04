from sqlalchemy import Column
from sqlalchemy import Integer
from sqlalchemy import String
from sqlalchemy import Float

from app.database import Base


class Budget(Base):
    __tablename__ = "budgets"

    id = Column(Integer, primary_key=True)

    category = Column(
        String,
        nullable=False
    )

    limit = Column(
        Float,
        nullable=False
    )

    spent = Column(
        Float,
        default=0
    )

    month = Column(
        String,
        nullable=False
    )