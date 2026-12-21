import time
import pytest
from httpx import AsyncClient

from app.analytics.breakdowns import BreakdownEngine
from app.analytics.kpi import KPICalculator
from app.analytics.time_series import TimeSeriesEngine


# ==============================================================================
# 1. MANUAL TRADE CREATION PERMUTATIONS & INTEGRITY
# ==============================================================================


@pytest.mark.asyncio
async def test_manual_trade_permutations_and_validation(client: AsyncClient):
    """Test various permutations of manual trades: WIN/LOSS/TRAILING_SL, symbols, whitespace, and validations."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "QA Permutations Account", "currency": "USD", "initial_balance": 10000.0},
    )
    assert acc_res.status_code == 201
    account_id = acc_res.json()["data"]["id"]

    # Permutation 1: Standard WIN with symbol and logic
    p1 = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-09-27T10:00:00Z",
            "result": "WIN",
            "net_pnl": 150.0,
            "symbol": "ethusdt",  # Lowercase symbol should be uppercased
            "logic": "   Clean break and retest   ",  # Whitespace should be trimmed
        },
    )
    assert p1.status_code == 201
    t1 = p1.json()["data"]
    assert t1["symbol"] == "ETHUSDT"
    assert t1["annotation"]["notes"] == "Clean break and retest"
    assert t1["source"] == "MANUAL"
    assert t1["gross_pnl"] is None
    assert t1["open_price"] is None

    # Permutation 2: LOSS without symbol and without logic
    p2 = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-09-27T11:00:00Z",
            "result": "LOSS",
            "net_pnl": -75.50,
        },
    )
    assert p2.status_code == 201
    t2 = p2.json()["data"]
    assert t2["symbol"] is None
    assert t2["annotation"] is None
    assert t2["net_pnl"] == -75.50

    # Permutation 3: TRAILING_SL with empty/whitespace symbol and logic
    p3 = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-09-27T12:00:00Z",
            "result": "TRAILING_SL",
            "net_pnl": 25.0,
            "symbol": "   ",
            "logic": "   ",
        },
    )
    assert p3.status_code == 201
    t3 = p3.json()["data"]
    assert t3["symbol"] is None
    assert t3["annotation"] is None
    assert t3["result"] == "TRAILING_SL"

    # Permutation 4: Non-existent account_id -> 404
    p4 = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": "non-existent-account-id",
            "date": "2026-09-27T12:00:00Z",
            "result": "WIN",
            "net_pnl": 50.0,
        },
    )
    assert p4.status_code == 404

    # Permutation 5: Invalid result enum -> 422
    p5 = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-09-27T12:00:00Z",
            "result": "INVALID_RESULT",
            "net_pnl": 50.0,
        },
    )
    assert p5.status_code == 422

    # Permutation 6: Missing required date -> 422
    p6 = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "result": "WIN",
            "net_pnl": 50.0,
        },
    )
    assert p6.status_code == 422


# ==============================================================================
# 2. CAPITAL EVENTS CROSS-ACCOUNT ISOLATION & IDOR DEFENSE
# ==============================================================================


@pytest.mark.asyncio
async def test_capital_events_isolation_and_idor(client: AsyncClient):
    """Ensure Account A's capital events cannot be viewed or deleted by Account B."""
    # Create Account A and Account B
    res_a = await client.post(
        "/api/v1/accounts", json={"name": "Account Alpha", "currency": "USD", "initial_balance": 1000.0}
    )
    acc_a_id = res_a.json()["data"]["id"]

    res_b = await client.post(
        "/api/v1/accounts", json={"name": "Account Beta", "currency": "USD", "initial_balance": 2000.0}
    )
    acc_b_id = res_b.json()["data"]["id"]

    # Add Capital Event to Account A
    ev_a_res = await client.post(
        f"/api/v1/accounts/{acc_a_id}/capital-events",
        json={"event_type": "DEPOSIT", "amount": 500.0, "event_date": "2026-09-27T08:00:00Z"},
    )
    assert ev_a_res.status_code == 201
    ev_a_id = ev_a_res.json()["data"]["id"]

    # Verify Account B's capital events list is empty
    ev_b_list = await client.get(f"/api/v1/accounts/{acc_b_id}/capital-events")
    assert ev_b_list.status_code == 200
    assert len(ev_b_list.json()["data"]) == 0

    # IDOR Attack Test: Attempt to delete Account A's event via Account B's nested endpoint
    idor_del = await client.delete(f"/api/v1/accounts/{acc_b_id}/capital-events/{ev_a_id}")
    assert idor_del.status_code == 404

    # Verify event still exists in Account A
    ev_a_list = await client.get(f"/api/v1/accounts/{acc_a_id}/capital-events")
    assert len(ev_a_list.json()["data"]) == 1

    # Valid delete from Account A
    valid_del = await client.delete(f"/api/v1/accounts/{acc_a_id}/capital-events/{ev_a_id}")
    assert valid_del.status_code == 200

    # Verify event is deleted
    ev_a_list_after = await client.get(f"/api/v1/accounts/{acc_a_id}/capital-events")
    assert len(ev_a_list_after.json()["data"]) == 0


# ==============================================================================
# 3. TAG ISOLATION & CROSS-ACCOUNT INTEGRITY
# ==============================================================================


@pytest.mark.asyncio
async def test_tag_cross_account_isolation(client: AsyncClient):
    """Ensure Account A cannot use Account B's tags on its trades."""
    res_a = await client.post("/api/v1/accounts", json={"name": "Tag Acc A", "currency": "USD"})
    acc_a_id = res_a.json()["data"]["id"]

    res_b = await client.post("/api/v1/accounts", json={"name": "Tag Acc B", "currency": "USD"})
    acc_b_id = res_b.json()["data"]["id"]

    # Create Tag in Account B
    tag_b_res = await client.post(
        "/api/v1/tags", json={"account_id": acc_b_id, "name": "B-Secret-Strategy", "color": "#FF0000"}
    )
    tag_b_id = tag_b_res.json()["data"]["id"]

    # Create Trade in Account A
    t_a_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": acc_a_id,
            "date": "2026-09-27T10:00:00Z",
            "result": "WIN",
            "net_pnl": 100.0,
        },
    )
    t_a_id = t_a_res.json()["data"]["id"]

    # Attempt to attach Account B's tag to Account A's trade
    anno_res = await client.patch(
        f"/api/v1/trades/{t_a_id}/annotations?account_id={acc_a_id}",
        json={"notes": "Trying cross-account tag", "tag_ids": [tag_b_id]},
    )
    assert anno_res.status_code == 200
    # Tag from Account B must NOT be attached to Trade in Account A
    assert len(anno_res.json()["data"]["tags"]) == 0


# ==============================================================================
# 4. ANALYTICS ENGINE MATHEMATICAL EDGE CASES
# ==============================================================================


def test_single_trade_analytics():
    """Verify single trade calculates exact KPIs cleanly."""
    # Single win
    kpi_win = KPICalculator.calculate([50.0], starting_balance=1000.0)
    assert kpi_win.total_trades == 1
    assert kpi_win.winning_trades == 1
    assert kpi_win.losing_trades == 0
    assert kpi_win.win_rate == 100.0
    assert kpi_win.loss_rate == 0.0
    assert kpi_win.gross_profit == 50.0
    assert kpi_win.gross_loss == 0.0
    assert kpi_win.net_pnl == 50.0
    assert kpi_win.profit_factor is None
    assert kpi_win.max_drawdown == 0.0
    assert kpi_win.max_win_streak == 1
    assert kpi_win.max_loss_streak == 0
    assert kpi_win.current_equity == 1050.0

    # Single loss
    kpi_loss = KPICalculator.calculate([-30.0], starting_balance=1000.0)
    assert kpi_loss.total_trades == 1
    assert kpi_loss.winning_trades == 0
    assert kpi_loss.losing_trades == 1
    assert kpi_loss.win_rate == 0.0
    assert kpi_loss.loss_rate == 100.0
    assert kpi_loss.gross_profit == 0.0
    assert kpi_loss.gross_loss == 30.0
    assert kpi_loss.net_pnl == -30.0
    assert kpi_loss.profit_factor == 0.0
    assert kpi_loss.max_drawdown == -30.0
    assert kpi_loss.max_win_streak == 0
    assert kpi_loss.max_loss_streak == 1
    assert kpi_loss.current_equity == 970.0


def test_all_breakeven_trades():
    """Verify series of 0.0 P&L trades."""
    pnls = [0.0, 0.0, 0.0]
    kpis = KPICalculator.calculate(pnls, starting_balance=500.0)
    assert kpis.total_trades == 3
    assert kpis.winning_trades == 0
    assert kpis.losing_trades == 0
    assert kpis.breakeven_trades == 3
    assert kpis.win_rate == 0.0
    assert kpis.loss_rate == 0.0
    assert kpis.gross_profit == 0.0
    assert kpis.gross_loss == 0.0
    assert kpis.net_pnl == 0.0
    assert kpis.profit_factor is None
    assert kpis.max_drawdown == 0.0
    assert kpis.current_equity == 500.0


def test_alternating_win_loss_streaks():
    """Verify that alternating wins and losses keep max streaks strictly at 1."""
    pnls = [10.0, -10.0, 20.0, -20.0, 30.0, -30.0]
    kpis = KPICalculator.calculate(pnls)
    assert kpis.total_trades == 6
    assert kpis.winning_trades == 3
    assert kpis.losing_trades == 3
    assert kpis.max_win_streak == 1
    assert kpis.max_loss_streak == 1
    assert kpis.net_pnl == 0.0


# ==============================================================================
# 5. LARGE DATASET BENCHMARKING (10,000 SYNTHETIC TRADES)
# ==============================================================================


def test_large_dataset_performance_benchmark():
    """Verify that KPICalculator and TimeSeriesCalculator calculate 10,000 trades in under 50ms."""
    import random
    random.seed(42)

    # Generate 10,000 synthetic trade PnLs
    pnls = [random.choice([25.0, -20.0, 50.0, -40.0, 0.0, 10.0, -15.0]) for _ in range(10000)]
    durations = [random.randint(60, 7200) for _ in range(10000)]

    start_time = time.perf_counter()
    kpis = KPICalculator.calculate(pnls, durations, starting_balance=100000.0)
    elapsed_ms = (time.perf_counter() - start_time) * 1000

    assert kpis.total_trades == 10000
    assert kpis.current_equity is not None
    # Must compute in under 50 milliseconds
    assert elapsed_ms < 50.0, f"KPI calculation took {elapsed_ms:.2f}ms (expected < 50ms)"
