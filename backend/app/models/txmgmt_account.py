from sqlalchemy import Column, String
from app.database import Base


class TxMgmtAccount(Base):
    __tablename__ = "txmgmt_accounts"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)