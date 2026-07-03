from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import db
from routes import router

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)


@app.on_event("startup")
def startup():
    db.create_tables()
    db.seed_accounts()


@app.get("/health")
def health():
    return {"status": "ok"}
