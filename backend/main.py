from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
from motor.motor_asyncio import AsyncIOMotorClient
from typing import Optional
from datetime import datetime
from pymongo.errors import OperationFailure, DuplicateKeyError
from pymongo import ReturnDocument

app = FastAPI()

# Enable CORS so your React frontend (port 5173) can communicate with your API securely
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify your frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Connect to MongoDB using the environment variable specified in docker-compose
MONGO_URI = os.getenv("MONGO_URI", "mongodb://mongodb:27017/personal_finance")
client = AsyncIOMotorClient(MONGO_URI)
db = client.get_default_database()


@app.on_event("startup")
async def startup_indexes():
    # Ensure a unique index for idempotency keys to prevent duplicate transactions
    try:
        await db.transactions.create_index("idempotency_key", unique=True, sparse=True)
    except Exception:
        # If index creation fails (already exists or other), ignore and continue
        pass

# Pydantic models for validation
class TransferRequest(BaseModel):
    from_account: str
    to_account: str
    amount: float

@app.get("/")
async def root():
    return {"status": "healthy", "message": "UnlockD API Server Alive"}

# 1. SEED ENDPOINT (Already working, kept for compatibility)
@app.post("/api/seed")
async def seed_db():
    await db.accounts.delete_many({})
    await db.accounts.insert_many([
        {"id": "acc_1", "name": "Checking Account", "balance": 1000.0},
        {"id": "acc_2", "name": "Savings Account", "balance": 500.0}
    ])
    return {"message": "Database seeded! (acc_1: $1000, acc_2: $500)"}

@app.get("/api/accounts")
async def get_accounts():
    accounts_cursor = db.accounts.find({}, {"_id": 0})
    accounts = await accounts_cursor.to_list(length=100)
    return accounts

@app.post("/api/transfer")
async def transfer_funds(payload: TransferRequest, idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key")):
    if payload.amount <= 0:
        raise HTTPException(status_code=400, detail="Transfer amount must be greater than zero.")
        
    if payload.from_account == payload.to_account:
        raise HTTPException(status_code=400, detail="Source and destination accounts must be distinct.")
    if idempotency_key:
        existing = await db.transactions.find_one({"idempotency_key": idempotency_key})
        if existing:
            return {"status": "success", "message": "Duplicate request ignored.", "transaction": existing}

    try:
        async with await client.start_session() as session:
            async with session.start_transaction():
                source = await db.accounts.find_one({"id": payload.from_account}, session=session)
                if not source:
                    raise HTTPException(status_code=404, detail="Source account not found.")

                if source["balance"] < payload.amount:
                    raise HTTPException(status_code=400, detail="Insufficient funds for transfer.")

                destination = await db.accounts.find_one({"id": payload.to_account}, session=session)
                if not destination:
                    raise HTTPException(status_code=404, detail="Destination account not found.")

                await db.accounts.update_one(
                    {"id": payload.from_account},
                    {"$inc": {"balance": -payload.amount}},
                    session=session
                )

                await db.accounts.update_one(
                    {"id": payload.to_account},
                    {"$inc": {"balance": payload.amount}},
                    session=session
                )

                transaction_doc = {
                    "from_account": payload.from_account,
                    "to_account": payload.to_account,
                    "amount": payload.amount,
                    "status": "completed",
                    "timestamp": datetime.utcnow(),
                    "idempotency_key": idempotency_key,
                }

                try:
                    await db.transactions.insert_one(transaction_doc, session=session)
                except Exception:
                    existing = None
                    if idempotency_key:
                        existing = await db.transactions.find_one({"idempotency_key": idempotency_key})
                    if existing:
                        return {"status": "success", "message": "Duplicate request ignored.", "transaction": existing}
                    raise
    except OperationFailure as e:
        msg = str(e)
        if "Transaction numbers are only allowed" in msg or getattr(e, 'code', None) == 20:
            src_update = await db.accounts.find_one_and_update(
                {"id": payload.from_account, "balance": {"$gte": payload.amount}},
                {"$inc": {"balance": -payload.amount}},
                return_document=ReturnDocument.BEFORE,
            )

            if not src_update:
                src_exists = await db.accounts.find_one({"id": payload.from_account})
                if not src_exists:
                    raise HTTPException(status_code=404, detail="Source account not found.")
                raise HTTPException(status_code=400, detail="Insufficient funds for transfer.")

            dest = await db.accounts.find_one({"id": payload.to_account})
            if not dest:
                await db.accounts.update_one({"id": payload.from_account}, {"$inc": {"balance": payload.amount}})
                raise HTTPException(status_code=404, detail="Destination account not found.")

            try:
                await db.accounts.update_one({"id": payload.to_account}, {"$inc": {"balance": payload.amount}})

                transaction_doc = {
                    "from_account": payload.from_account,
                    "to_account": payload.to_account,
                    "amount": payload.amount,
                    "status": "completed",
                    "timestamp": datetime.utcnow(),
                    "idempotency_key": idempotency_key,
                }
                try:
                    await db.transactions.insert_one(transaction_doc)
                except DuplicateKeyError:
                    existing = await db.transactions.find_one({"idempotency_key": idempotency_key})
                    # rollback credit and source decrement
                    await db.accounts.update_one({"id": payload.to_account}, {"$inc": {"balance": -payload.amount}})
                    await db.accounts.update_one({"id": payload.from_account}, {"$inc": {"balance": payload.amount}})
                    if existing:
                        return {"status": "success", "message": "Duplicate request ignored.", "transaction": existing}
                    raise
            except Exception as inner_e:
                await db.accounts.update_one({"id": payload.from_account}, {"$inc": {"balance": payload.amount}})
                raise HTTPException(status_code=500, detail=f"Failed to complete transfer: {inner_e}")
        else:
            raise

    return {"status": "success", "message": f"Successfully transferred ${payload.amount}"}