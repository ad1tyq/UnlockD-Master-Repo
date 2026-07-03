import pytest
from httpx import AsyncClient
from main import app


@pytest.mark.asyncio
async def test_transfer_success_and_idempotency():
    async with AsyncClient(app=app, base_url="http://test") as ac:
        # Seed DB
        r = await ac.post("/api/seed")
        assert r.status_code == 200

        # Get accounts
        r = await ac.get("/api/accounts")
        assert r.status_code == 200
        accounts = r.json()
        assert any(a["id"] == "acc_1" for a in accounts)
        assert any(a["id"] == "acc_2" for a in accounts)

        # Successful transfer
        payload = {"from_account": "acc_1", "to_account": "acc_2", "amount": 10.0}
        headers = {"Idempotency-Key": "test-key-1"}
        r = await ac.post("/api/transfer", json=payload, headers=headers)
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "success"

        # Duplicate transfer with same idempotency key should be ignored
        r2 = await ac.post("/api/transfer", json=payload, headers=headers)
        assert r2.status_code == 200
        assert "Duplicate" in r2.json()["message"] or r2.json().get("status") == "success"


@pytest.mark.asyncio
async def test_overdraft_and_invalid_cases():
    async with AsyncClient(app=app, base_url="http://test") as ac:
        # Seed DB
        r = await ac.post("/api/seed")
        assert r.status_code == 200

        # Overdraft attempt
        payload = {"from_account": "acc_2", "to_account": "acc_1", "amount": 1000000.0}
        r = await ac.post("/api/transfer", json=payload)
        assert r.status_code == 400
        assert "Insufficient funds" in r.json()["detail"] or "Insufficient" in r.json().get("detail", "")

        # Invalid amount
        payload = {"from_account": "acc_1", "to_account": "acc_2", "amount": -5.0}
        r = await ac.post("/api/transfer", json=payload)
        assert r.status_code == 400

        # Same account transfer
        payload = {"from_account": "acc_1", "to_account": "acc_1", "amount": 10.0}
        r = await ac.post("/api/transfer", json=payload)
        assert r.status_code == 400
*** End Patch