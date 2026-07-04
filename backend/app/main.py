"""
UnlockD API — FastAPI backend.

Runs entirely locally with zero external services:

    pip install -r requirements.txt
    uvicorn app.main:app --reload

"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine

# Import every model so Base.metadata knows about all tables before create_all runs.
from app.models.group import Group
from app.models.member import Member
from app.models.expense import Expense
from app.models.expense_share import ExpenseShare
from app.models.settlement import Settlement
from app.models.budget import Budget
from app.models.account import Account
from app.models.transaction import Transaction
from app.models.goal import Goal, GoalContribution

from app.routes.group_routes import router as group_router
from app.routes.member_routes import router as member_router
from app.routes.expense_routes import router as expense_router
from app.routes.settlement_routes import router as settlement_router
from app.routes.budget_routes import router as budget_router
from app.routes.transaction_routes import router as transaction_router
from app.routes.goal_routes import router as goal_router
from app.models.txmgmt_account import TxMgmtAccount
from app.models.txmgmt_transaction import TxMgmtTransaction

from app.routes.txmgmt_routes import router as txmgmt_router
from app.routes.analytics_routes import router as analytics_router

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="UnlockD API",
    description="Backend for UnlockD — groups/splits, budgets, ledger transfers, and savings goals.",
    version="1.0.0",
)

# CORS: allow the local Vite dev server (and any origin, for zero-config demos)
# to call this API directly from the browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(group_router)
app.include_router(member_router)
app.include_router(expense_router)
app.include_router(settlement_router)
app.include_router(budget_router)
app.include_router(transaction_router)
app.include_router(goal_router)
app.include_router(txmgmt_router)
app.include_router(analytics_router)


@app.get("/")
def root():
    return {"message": "UnlockD Backend Running", "docs": "/docs"}


@app.get("/health")
def health():
    return {"status": "ok"}
