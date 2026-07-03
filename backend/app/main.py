from fastapi import FastAPI

from app.database import Base
from app.database import engine

from app.models.group import Group
from app.models.member import Member
from app.models.expense import Expense
from app.models.expense_share import ExpenseShare
from app.models.settlement import Settlement
from app.routes.group_routes import router as group_router
from app.routes.member_routes import router as member_router
from app.routes.expense_routes import router as expense_router
from app.routes.settlement_routes import router as settlement_router

Base.metadata.create_all(bind=engine)

app = FastAPI(title="UnlockD API")
app.include_router(group_router)
app.include_router(member_router)
app.include_router(expense_router)
app.include_router(settlement_router)

@app.get("/")
def root():
    return {"message": "UnlockD Backend Running"}