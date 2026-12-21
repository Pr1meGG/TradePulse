import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_manual_trade_creation_and_zero_fabricated_facts(client: AsyncClient):
    """Verify that manual trade creation registers authoritative fields and keeps execution fields strictly NULL."""
    # 1. Create Account
    acc_res = await client.post(
        "/api/v1/accounts",
        json={
            "name": "Manual Trading Account",
            "broker": "CoinDCX",
            "currency": "INR",
            "initial_balance": 50000.0,
        },
    )
    account_id = acc_res.json()["data"]["id"]

    # 2. Add manual trade with only: Date, Result, Net P&L, Logic, Symbol
    trade_payload = {
        "account_id": account_id,
        "date": "2026-09-27T18:30:00Z",
        "result": "WIN",
        "net_pnl": 425.50,
        "logic": "BTC 4H resistance breakout with high volume",
        "symbol": "BTCINR",
    }
    create_res = await client.post("/api/v1/trades/manual", json=trade_payload)
    assert create_res.status_code == 201
    trade_data = create_res.json()["data"]

    # Verify authoritative fields
    assert trade_data["account_id"] == account_id
    assert trade_data["source"] == "MANUAL"
    assert trade_data["result"] == "WIN"
    assert trade_data["net_pnl"] == 425.50
    assert trade_data["symbol"] == "BTCINR"
    assert trade_data["ticket"].startswith("MANUAL-")
    assert trade_data["annotation"]["notes"] == "BTC 4H resistance breakout with high volume"

    # STRICT DATA INTEGRITY: Execution/broker fields MUST be None/NULL (Zero fabricated facts)
    assert trade_data["gross_pnl"] is None
    assert trade_data["open_price"] is None
    assert trade_data["close_price"] is None
    assert trade_data["quantity"] is None
    assert trade_data["duration_seconds"] is None
    assert trade_data["open_time"] is None
    assert trade_data["trade_type"] is None
    assert trade_data["stop_loss"] is None
    assert trade_data["take_profit"] is None
    assert trade_data["commission"] is None
    assert trade_data["taxes"] is None
    assert trade_data["swap"] is None
    assert trade_data["pnl_percentage"] is None
    assert trade_data["pips"] is None

    # 3. Add second manual trade with NO symbol and NO logic (Result: TRAILING_SL)
    trade_payload_2 = {
        "account_id": account_id,
        "date": "2026-09-27T19:00:00Z",
        "result": "TRAILING_SL",
        "net_pnl": 120.00,
    }
    create_res_2 = await client.post("/api/v1/trades/manual", json=trade_payload_2)
    assert create_res_2.status_code == 201
    trade_data_2 = create_res_2.json()["data"]
    assert trade_data_2["result"] == "TRAILING_SL"
    assert trade_data_2["symbol"] is None
    assert trade_data_2["annotation"] is None

    # 4. Check KPIs reflect manual trades
    kpi_res = await client.get(f"/api/v1/analytics/summary?account_id={account_id}")
    assert kpi_res.status_code == 200
    kpis = kpi_res.json()["data"]
    assert kpis["total_trades"] == 2
    assert kpis["winning_trades"] == 2
    assert kpis["net_pnl"] == 545.50
    assert kpis["trailing_sl_trades"] == 1
    assert kpis["result_breakdown"]["WIN"] == 1
    assert kpis["result_breakdown"]["TRAILING_SL"] == 1


@pytest.mark.asyncio
async def test_capital_events_crud_and_kpi_impact(client: AsyncClient):
    """Verify that capital deposits and withdrawals are recorded and update equity without distorting trading metrics."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={
            "name": "Capital Events Account",
            "currency": "INR",
            "initial_balance": 100000.0,
        },
    )
    account_id = acc_res.json()["data"]["id"]

    # 1. Add Deposit
    deposit_res = await client.post(
        f"/api/v1/accounts/{account_id}/capital-events",
        json={
            "event_type": "DEPOSIT",
            "amount": 25000.0,
            "event_date": "2026-09-27T12:00:00Z",
            "notes": "Salary savings deposit",
        },
    )
    assert deposit_res.status_code == 201
    deposit_id = deposit_res.json()["data"]["id"]

    # 2. Add Withdrawal
    withdrawal_res = await client.post(
        f"/api/v1/accounts/{account_id}/capital-events",
        json={
            "event_type": "WITHDRAWAL",
            "amount": 5000.0,
            "event_date": "2026-09-27T15:00:00Z",
            "notes": "Emergency withdrawal",
        },
    )
    assert withdrawal_res.status_code == 201
    withdrawal_id = withdrawal_res.json()["data"]["id"]

    # 3. List capital events
    list_res = await client.get(f"/api/v1/accounts/{account_id}/capital-events")
    assert list_res.status_code == 200
    events = list_res.json()["data"]
    assert len(events) == 2

    # 4. Check KPI HUD
    kpi_res = await client.get(f"/api/v1/analytics/summary?account_id={account_id}")
    kpis = kpi_res.json()["data"]
    assert kpis["total_deposits"] == 25000.0
    assert kpis["total_withdrawals"] == 5000.0
    assert kpis["total_capital_added"] == 20000.0
    # Current Equity = initial_balance (100,000) + capital_added (20,000) + net_pnl (0) = 120,000
    assert kpis["current_equity"] == 120000.0
    # Trading P&L is pure and 0
    assert kpis["net_pnl"] == 0.0

    # 5. Delete withdrawal
    del_res = await client.delete(f"/api/v1/capital-events/{withdrawal_id}?account_id={account_id}")
    assert del_res.status_code == 200

    # Check updated KPIs
    kpi_res_2 = await client.get(f"/api/v1/analytics/summary?account_id={account_id}")
    kpis_2 = kpi_res_2.json()["data"]
    assert kpis_2["total_capital_added"] == 25000.0
    assert kpis_2["current_equity"] == 125000.0
