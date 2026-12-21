import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_account_crud_flow(client: AsyncClient):
    # 1. Create Account
    create_payload = {
        "name": "Prop Trading Book",
        "broker": "FTMO",
        "account_number": "TEST-ACCOUNT-001",
        "currency": "USD",
        "source_timezone": "UTC",
        "initial_balance": 10000.0,
    }
    res = await client.post("/api/v1/accounts", json=create_payload)
    assert res.status_code == 201
    data = res.json()["data"]
    account_id = data["id"]
    assert data["name"] == "Prop Trading Book"
    assert data["broker"] == "FTMO"
    assert data["initial_balance"] == 10000.0

    # 2. Duplicate Account Name Validation
    dup_res = await client.post("/api/v1/accounts", json=create_payload)
    assert dup_res.status_code == 409  # Conflict / Duplicate

    # 3. Get Account
    get_res = await client.get(f"/api/v1/accounts/{account_id}")
    assert get_res.status_code == 200
    assert get_res.json()["data"]["id"] == account_id

    # 4. Update Account
    update_res = await client.patch(
        f"/api/v1/accounts/{account_id}",
        json={"name": "Prop Book 50k", "initial_balance": 50000.0},
    )
    assert update_res.status_code == 200
    assert update_res.json()["data"]["name"] == "Prop Book 50k"
    assert update_res.json()["data"]["initial_balance"] == 50000.0

    # 5. List Accounts
    list_res = await client.get("/api/v1/accounts")
    assert list_res.status_code == 200
    accounts = list_res.json()["data"]
    assert len(accounts) >= 1
    assert any(a["id"] == account_id for a in accounts)

    # 6. Delete Account
    del_res = await client.delete(f"/api/v1/accounts/{account_id}")
    assert del_res.status_code == 200
    assert del_res.json()["data"]["deleted"] is True


@pytest.mark.asyncio
async def test_account_defaults_currency_to_inr(client: AsyncClient):
    res = await client.post(
        "/api/v1/accounts",
        json={"name": "Default INR Synth Book", "broker": "Synthetic"},
    )
    assert res.status_code == 201
    data = res.json()["data"]
    assert data["currency"] == "INR"
    assert data["initial_balance"] is None
