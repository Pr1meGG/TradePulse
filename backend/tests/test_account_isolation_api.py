import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_multi_account_strict_isolation(client: AsyncClient, synthetic_mt_xlsx: bytes):
    # 1. Create Account A (with starting balance) and Account B (without starting balance)
    acc_a_res = await client.post(
        "/api/v1/accounts",
        json={
            "name": "Trader Account Alpha",
            "broker": "Broker A",
            "currency": "USD",
            "source_timezone": "UTC",
            "initial_balance": 5000.0,
        },
    )
    assert acc_a_res.status_code == 201
    account_a_id = acc_a_res.json()["data"]["id"]

    acc_b_res = await client.post(
        "/api/v1/accounts",
        json={
            "name": "Trader Account Beta",
            "broker": "Broker B",
            "currency": "EUR",
            "source_timezone": "Europe/London",
            "initial_balance": None,
        },
    )
    assert acc_b_res.status_code == 201
    account_b_id = acc_b_res.json()["data"]["id"]

    # 2. Import 135 trades into Account A
    files = {
        "file": (
            "sanitized_mt_trades.xlsx",
            synthetic_mt_xlsx,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }
    preview_res = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_a_id},
        files=files,
    )
    assert preview_res.status_code == 200
    batch_a_id = preview_res.json()["data"]["batch_id"]

    commit_res = await client.post(
        f"/api/v1/imports/{batch_a_id}/commit?account_id={account_a_id}"
    )
    assert commit_res.status_code == 200

    # 3. Verify Account A has 135 trades and calculated metrics
    summary_a = (await client.get(f"/api/v1/analytics/summary?account_id={account_a_id}")).json()[
        "data"
    ]
    assert summary_a["total_trades"] == 135
    assert summary_a["net_pnl"] == 101.40
    assert summary_a["starting_balance"] == 5000.0
    assert summary_a["current_equity"] == 5101.40
    assert summary_a["total_return_percentage"] == pytest.approx(2.028, abs=1e-2)

    # 4. Verify Account B is completely empty & isolated
    summary_b = (await client.get(f"/api/v1/analytics/summary?account_id={account_b_id}")).json()[
        "data"
    ]
    assert summary_b["total_trades"] == 0
    assert summary_b["winning_trades"] == 0
    assert summary_b["net_pnl"] == 0.0
    assert summary_b["starting_balance"] is None
    assert summary_b["current_equity"] is None
    assert summary_b["total_return_percentage"] is None

    # Verify Account B equity curve and calendar are empty
    equity_b = (
        await client.get(f"/api/v1/analytics/equity-curve?account_id={account_b_id}")
    ).json()["data"]
    assert len(equity_b) == 0

    calendar_b = (await client.get(f"/api/v1/analytics/calendar?account_id={account_b_id}")).json()[
        "data"
    ]
    assert len(calendar_b) == 0

    # Verify Account B trades list is empty
    trades_b = (await client.get(f"/api/v1/trades?account_id={account_b_id}")).json()
    assert len(trades_b["data"]) == 0
    assert trades_b["meta"]["total_count"] == 0

    # Verify Import batches are isolated
    batches_a = (await client.get(f"/api/v1/imports?account_id={account_a_id}")).json()["data"]
    assert len(batches_a) == 1
    assert batches_a[0]["id"] == batch_a_id

    batches_b = (await client.get(f"/api/v1/imports?account_id={account_b_id}")).json()["data"]
    assert len(batches_b) == 0

    # Verify single import batch retrieval
    batch_get_res = await client.get(f"/api/v1/imports/{batch_a_id}?account_id={account_a_id}")
    assert batch_get_res.status_code == 200
    assert batch_get_res.json()["data"]["id"] == batch_a_id
    assert batch_get_res.json()["data"]["status"] == "COMMITTED"

    # 5. Tag isolation: Create tags in Account A and Account B
    await client.post(
        "/api/v1/tags",
        json={"account_id": account_a_id, "name": "Alpha-Trend", "color": "#3B82F6"},
    )

    await client.post(
        "/api/v1/tags",
        json={"account_id": account_b_id, "name": "Beta-MeanReversion", "color": "#EF4444"},
    )

    tags_list_a = (await client.get(f"/api/v1/tags?account_id={account_a_id}")).json()["data"]
    assert len(tags_list_a) == 1
    assert tags_list_a[0]["name"] == "Alpha-Trend"

    tags_list_b = (await client.get(f"/api/v1/tags?account_id={account_b_id}")).json()["data"]
    assert len(tags_list_b) == 1
    assert tags_list_b[0]["name"] == "Beta-MeanReversion"
