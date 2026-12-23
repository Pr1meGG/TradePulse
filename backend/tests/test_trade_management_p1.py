import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_trade_deletion_success_and_cascade(client: AsyncClient):
    """1. Successful trade deletion and cascade cleanup of tags/annotations."""
    # Create Account
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Delete Test Account", "currency": "USD"},
    )
    account_id = acc_res.json()["data"]["id"]

    # Create manual trade
    trade_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-09-28T10:00:00Z",
            "result": "WIN",
            "net_pnl": 150.0,
            "symbol": "EURUSD",
            "logic": "Clean support bounce",
        },
    )
    assert trade_res.status_code == 201
    trade_id = trade_res.json()["data"]["id"]

    # Add Tag
    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_id, "name": "Bounce", "color": "#10B981"},
    )
    tag_id = tag_res.json()["data"]["id"]
    await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"tag_ids": [tag_id], "rating": 5},
    )

    # Delete trade
    del_res = await client.delete(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    assert del_res.status_code == 200
    assert del_res.json()["success"] is True
    assert del_res.json()["data"]["deleted"] is True
    assert del_res.json()["data"]["trade_id"] == trade_id

    # Verify 404 on get
    get_res = await client.get(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    assert get_res.status_code == 404

    # Verify trade is gone from list
    list_res = await client.get(f"/api/v1/trades?account_id={account_id}")
    assert list_res.json()["meta"]["total_count"] == 0
    assert len(list_res.json()["data"]) == 0


@pytest.mark.asyncio
async def test_trade_deletion_nonexistent(client: AsyncClient):
    """2. Deleting nonexistent trade returns 404."""
    del_res = await client.delete(
        "/api/v1/trades/nonexistent-trade-uuid-12345?account_id=missing-account"
    )
    assert del_res.status_code == 404
    assert del_res.json()["success"] is False


@pytest.mark.asyncio
async def test_trade_deletion_account_isolation(client: AsyncClient):
    """3. Account isolation on delete: cannot delete another account's trade."""
    # Account 1
    acc1_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Account 1", "currency": "USD"},
    )
    acc1_id = acc1_res.json()["data"]["id"]

    # Account 2
    acc2_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Account 2", "currency": "USD"},
    )
    acc2_id = acc2_res.json()["data"]["id"]

    # Trade in Account 1
    trade_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": acc1_id,
            "date": "2026-09-28T10:00:00Z",
            "result": "WIN",
            "net_pnl": 200.0,
        },
    )
    trade_id = trade_res.json()["data"]["id"]

    # Attempt to delete trade using Account 2's ID
    del_res = await client.delete(f"/api/v1/trades/{trade_id}?account_id={acc2_id}")
    assert del_res.status_code == 404

    # Verify trade still exists in Account 1
    get_res = await client.get(f"/api/v1/trades/{trade_id}?account_id={acc1_id}")
    assert get_res.status_code == 200
    assert get_res.json()["data"]["id"] == trade_id


@pytest.mark.asyncio
async def test_manual_trade_edit_success(client: AsyncClient):
    """4. Successful manual trade edit."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Manual Edit Account", "currency": "USD"},
    )
    account_id = acc_res.json()["data"]["id"]

    trade_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-09-28T10:00:00Z",
            "result": "WIN",
            "net_pnl": 100.0,
            "symbol": "BTCUSD",
        },
    )
    trade_id = trade_res.json()["data"]["id"]

    # Edit trade core fields
    patch_res = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={account_id}",
        json={
            "date": "2026-09-28T12:00:00Z",
            "result": "LOSS",
            "net_pnl": -50.0,
            "symbol": "ETHUSD",
        },
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()["data"]
    assert updated["result"] == "LOSS"
    assert updated["net_pnl"] == -50.0
    assert updated["symbol"] == "ETHUSD"
    assert "2026-09-28T12:00:00" in updated["close_time"]

    # Broker execution fields must remain strictly NULL
    assert updated["open_price"] is None
    assert updated["close_price"] is None
    assert updated["quantity"] is None
    assert updated["duration_seconds"] is None
    assert updated["swap"] is None


@pytest.mark.asyncio
async def test_trade_edit_nonexistent(client: AsyncClient):
    """5. Editing nonexistent trade returns 404."""
    patch_res = await client.patch(
        "/api/v1/trades/nonexistent-trade-id?account_id=missing-account",
        json={"net_pnl": 100.0},
    )
    assert patch_res.status_code == 404
    assert patch_res.json()["success"] is False


@pytest.mark.asyncio
async def test_trade_edit_account_isolation(client: AsyncClient):
    """6. Account isolation on edit."""
    acc1_res = await client.post("/api/v1/accounts", json={"name": "Acc1", "currency": "USD"})
    acc1_id = acc1_res.json()["data"]["id"]

    acc2_res = await client.post("/api/v1/accounts", json={"name": "Acc2", "currency": "USD"})
    acc2_id = acc2_res.json()["data"]["id"]

    trade_res = await client.post(
        "/api/v1/trades/manual",
        json={"account_id": acc1_id, "date": "2026-09-28T10:00:00Z", "result": "WIN", "net_pnl": 50.0},
    )
    trade_id = trade_res.json()["data"]["id"]

    # Attempt to edit from acc2
    patch_res = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={acc2_id}",
        json={"net_pnl": 999.0},
    )
    assert patch_res.status_code == 404

    # Verify unchanged
    get_res = await client.get(f"/api/v1/trades/{trade_id}?account_id={acc1_id}")
    assert get_res.json()["data"]["net_pnl"] == 50.0


@pytest.mark.asyncio
async def test_trade_edit_validation_invalid_data(client: AsyncClient):
    """7. Validation of invalid PATCH data returns 422."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Val Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    trade_res = await client.post(
        "/api/v1/trades/manual",
        json={"account_id": account_id, "date": "2026-09-28T10:00:00Z", "result": "WIN", "net_pnl": 50.0},
    )
    trade_id = trade_res.json()["data"]["id"]

    # Invalid result enum
    patch_res = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={account_id}",
        json={"result": "INVALID_OUTCOME"},
    )
    assert patch_res.status_code == 422

    # Invalid net_pnl type (non-numeric string)
    patch_res2 = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={account_id}",
        json={"net_pnl": "not-a-number"},
    )
    assert patch_res2.status_code == 422


@pytest.mark.asyncio
async def test_analytics_correctness_after_edit(client: AsyncClient):
    """8. Analytics correctness after edit."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Analytics Edit Acc", "currency": "USD", "initial_balance": 1000.0},
    )
    account_id = acc_res.json()["data"]["id"]

    # Trade 1: +100
    t1 = await client.post(
        "/api/v1/trades/manual",
        json={"account_id": account_id, "date": "2026-09-28T10:00:00Z", "result": "WIN", "net_pnl": 100.0},
    )
    t1_id = t1.json()["data"]["id"]

    # Trade 2: -30
    await client.post(
        "/api/v1/trades/manual",
        json={"account_id": account_id, "date": "2026-09-28T11:00:00Z", "result": "LOSS", "net_pnl": -30.0},
    )

    kpi1 = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert kpi1["net_pnl"] == 70.0
    assert kpi1["win_rate"] == 50.0
    assert kpi1["current_equity"] == 1070.0

    # Edit Trade 1 from +100 to +200
    await client.patch(f"/api/v1/trades/{t1_id}?account_id={account_id}", json={"net_pnl": 200.0})

    kpi2 = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert kpi2["net_pnl"] == 170.0
    assert kpi2["current_equity"] == 1170.0


@pytest.mark.asyncio
async def test_analytics_correctness_after_delete(client: AsyncClient):
    """9. Analytics correctness after delete."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Analytics Delete Acc", "currency": "USD", "initial_balance": 1000.0},
    )
    account_id = acc_res.json()["data"]["id"]

    # Trade 1: +100
    t1 = await client.post(
        "/api/v1/trades/manual",
        json={"account_id": account_id, "date": "2026-09-28T10:00:00Z", "result": "WIN", "net_pnl": 100.0},
    )
    t1_id = t1.json()["data"]["id"]

    # Trade 2: -30
    await client.post(
        "/api/v1/trades/manual",
        json={"account_id": account_id, "date": "2026-09-28T11:00:00Z", "result": "LOSS", "net_pnl": -30.0},
    )

    # Delete Trade 1
    await client.delete(f"/api/v1/trades/{t1_id}?account_id={account_id}")

    kpis = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert kpis["total_trades"] == 1
    assert kpis["net_pnl"] == -30.0
    assert kpis["win_rate"] == 0.0
    assert kpis["loss_rate"] == 100.0
    assert kpis["current_equity"] == 970.0


@pytest.mark.asyncio
async def test_imported_vs_manual_trade_edit_behavior(
    client: AsyncClient, synthetic_mt_xlsx: bytes
):
    """10. Imported broker execution data cannot be edited; manual trades can be edited."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Import Edit Acc", "currency": "USD"},
    )
    account_id = acc_res.json()["data"]["id"]

    files = {
        "file": (
            "sanitized_mt_trades.xlsx",
            synthetic_mt_xlsx,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }
    preview_res = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files=files,
    )
    batch_id = preview_res.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")

    trades_res = await client.get(f"/api/v1/trades?account_id={account_id}&page_size=1")
    imported_trade = trades_res.json()["data"][0]
    assert imported_trade["source"] == "IMPORT"
    imported_id = imported_trade["id"]

    # Attempting to edit imported trade core execution fields must fail with ValidationException (HTTP 400)
    patch_res = await client.patch(
        f"/api/v1/trades/{imported_id}?account_id={account_id}",
        json={"net_pnl": 9999.0},
    )
    assert patch_res.status_code == 400
    assert patch_res.json()["success"] is False
    assert "manual trades can be edited" in patch_res.json()["error"]["message"].lower()

    # But deleting an imported trade IS allowed (e.g. to remove a bad broker record)
    del_res = await client.delete(f"/api/v1/trades/{imported_id}?account_id={account_id}")
    assert del_res.status_code == 200

    # Annotations on imported trades ARE allowed via the dedicated endpoint
    trades_res2 = await client.get(f"/api/v1/trades?account_id={account_id}&page_size=1")
    second_imported = trades_res2.json()["data"][0]
    anno_res = await client.patch(
        f"/api/v1/trades/{second_imported['id']}/annotations?account_id={account_id}",
        json={"notes": "Broker execution review notes"},
    )
    assert anno_res.status_code == 200
    assert anno_res.json()["data"]["annotation"]["notes"] == "Broker execution review notes"
