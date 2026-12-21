import csv
import io
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.trade import Trade


async def _create_account(client: AsyncClient, name: str = "Synth Book") -> str:
    res = await client.post(
        "/api/v1/accounts",
        json={"name": name, "currency": "INR", "initial_balance": 100000.0},
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


async def _create_six_field_trade(
    client: AsyncClient,
    account_id: str,
    *,
    symbol: str = "XAUUSD",
    trade_type: str = "BUY",
    quantity: float = 0.25,
    net_pnl: float = 100.0,
    strategy: str = "radar",
    result: str = "TP",
    is_demo: bool = False,
) -> dict:
    res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "symbol": symbol,
            "trade_type": trade_type,
            "quantity": quantity,
            "net_pnl": net_pnl,
            "strategy": strategy,
            "result": result,
            "is_demo": is_demo,
        },
    )
    assert res.status_code == 201
    return res.json()["data"]


@pytest.mark.asyncio
async def test_four_results_with_opposite_and_zero_signs(client: AsyncClient):
    account_id = await _create_account(client, "Six-Field Sign Book")

    tp_neg = await _create_six_field_trade(
        client, account_id, symbol="btcusd", trade_type="buy", quantity=0.125,
        net_pnl=-42.5, strategy="radar", result="TP",
    )
    sl_pos = await _create_six_field_trade(
        client, account_id, symbol="ETHUSD", trade_type="SELL", quantity=0.5,
        net_pnl=85.25, strategy="ORB Scalp", result="SL",
    )
    tsl_zero = await _create_six_field_trade(
        client, account_id, symbol="XAUUSD", trade_type="BUY", quantity=1.0,
        net_pnl=0.0, strategy="  radar  ", result="TRAILING_SL",
    )
    mc_neg = await _create_six_field_trade(
        client, account_id, symbol="EURUSD", trade_type="SELL", quantity=0.25,
        net_pnl=-10.0, strategy="orb scalp", result="MANUAL_CLOSE",
    )

    assert tp_neg["symbol"] == "BTCUSD"
    assert tp_neg["trade_type"] == "BUY"
    assert tp_neg["net_pnl"] == -42.5
    assert tp_neg["is_progress_eligible"] is True
    assert tp_neg["open_price"] is None
    assert tp_neg["close_price"] is None
    assert sl_pos["net_pnl"] == 85.25
    assert tsl_zero["net_pnl"] == 0.0
    assert tsl_zero["strategy"] == "radar"
    assert mc_neg["net_pnl"] == -10.0

    # Validation checks on six-field creates
    for bad_payload in [
        {"account_id": account_id, "symbol": "BTCUSD", "net_pnl": 10.0, "result": "TP"},
        {
            "account_id": account_id,
            "symbol": "BTCUSD",
            "trade_type": "BUY",
            "quantity": 0.1,
            "net_pnl": 10.0,
            "strategy": "radar",
            "result": "WIN",
        },
        {
            "account_id": account_id,
            "symbol": "BTCUSD",
            "trade_type": "BUY",
            "quantity": 0,
            "net_pnl": 10.0,
            "strategy": "radar",
            "result": "TP",
        },
        {
            "account_id": account_id,
            "symbol": "BTCUSD",
            "trade_type": "BUY",
            "quantity": 0.1,
            "net_pnl": 10.123,
            "strategy": "radar",
            "result": "TP",
        },
    ]:
        bad_res = await client.post("/api/v1/trades/manual", json=bad_payload)
        assert bad_res.status_code == 422

    summary = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert summary["total_trades"] == 4
    assert summary["winning_trades"] == 1
    assert summary["losing_trades"] == 2
    assert summary["breakeven_trades"] == 1
    assert summary["net_pnl"] == 32.75
    assert summary["manual_trade_count"] == 4
    assert summary["exit_result_counts"] == {
        "TP": 1,
        "SL": 1,
        "TRAILING_SL": 1,
        "MANUAL_CLOSE": 1,
        "UNCLASSIFIED": 0,
    }
    assert summary["result_breakdown"]["TP"] == 1
    assert summary["result_breakdown"]["SL"] == 1
    assert summary["result_breakdown"]["TRAILING_SL"] == 1
    assert summary["result_breakdown"]["MANUAL_CLOSE"] == 1
    assert set(summary["strategies"]) == {"radar", "ORB Scalp"}


@pytest.mark.asyncio
async def test_strategy_and_result_breakdowns(client: AsyncClient):
    account_id = await _create_account(client, "Breakdown Book")

    await _create_six_field_trade(
        client, account_id, net_pnl=100.0, strategy="ORB Scalp", result="TP"
    )
    await _create_six_field_trade(
        client, account_id, net_pnl=-30.0, strategy="orb scalp", result="SL"
    )
    await _create_six_field_trade(
        client, account_id, net_pnl=20.0, strategy="radar", result="TRAILING_SL"
    )
    await _create_six_field_trade(
        client, account_id, net_pnl=0.0, strategy="radar", result="MANUAL_CLOSE"
    )
    await _create_six_field_trade(
        client, account_id, net_pnl=500.0, strategy="DemoStrat", result="TP", is_demo=True
    )
    legacy_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-05-01T10:00:00Z",
            "result": "WIN",
            "net_pnl": 50.0,
        },
    )
    assert legacy_res.status_code == 201

    strat_items = (
        await client.get(
            f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension=strategy&exclude_demo=true"
        )
    ).json()["data"]
    by_strat = {item["key"]: item for item in strat_items}
    assert set(by_strat.keys()) == {"ORB Scalp", "radar", "UNSPECIFIED"}
    assert by_strat["ORB Scalp"]["total_trades"] == 2
    assert by_strat["ORB Scalp"]["net_pnl"] == 70.0
    assert by_strat["radar"]["total_trades"] == 2
    assert by_strat["radar"]["net_pnl"] == 20.0
    assert by_strat["UNSPECIFIED"]["total_trades"] == 1
    assert by_strat["UNSPECIFIED"]["net_pnl"] == 50.0

    result_items = (
        await client.get(
            f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension=result&exclude_demo=true"
        )
    ).json()["data"]
    by_result = {item["key"]: item for item in result_items}
    assert set(by_result.keys()) == {"TP", "SL", "TRAILING_SL", "MANUAL_CLOSE", "UNCLASSIFIED"}
    assert by_result["TP"]["total_trades"] == 1
    assert by_result["UNCLASSIFIED"]["net_pnl"] == 50.0


@pytest.mark.asyncio
async def test_progress_eligibility_vs_demo_import_legacy_and_account_isolation(client: AsyncClient):
    acc_a = await _create_account(client, "Alpha Book")
    acc_b = await _create_account(client, "Beta Book")

    t_a1 = await _create_six_field_trade(client, acc_a, strategy="AlphaEdge", result="TP", net_pnl=40.0)
    await _create_six_field_trade(client, acc_a, strategy="radar", result="SL", net_pnl=-15.0)
    demo_t = await _create_six_field_trade(
        client, acc_a, strategy="DemoSecret", result="TP", net_pnl=999.0, is_demo=True
    )
    assert demo_t["is_progress_eligible"] is False
    assert demo_t["is_demo"] is True

    legacy_t = (
        await client.post(
            "/api/v1/trades/manual",
            json={
                "account_id": acc_a,
                "date": "2026-05-02T09:00:00Z",
                "result": "WIN",
                "net_pnl": 25.0,
            },
        )
    ).json()["data"]
    assert legacy_t["is_progress_eligible"] is False

    csv_bytes = (
        "Ticket,Open Time,Type,Size,Item,Open Price,Close Time,Close Price,Profit\n"
        "IMP-901,2026.05.03 09:00:00,buy,0.10,EURUSD,1.1000,2026.05.03 10:00:00,1.1050,50.00\n"
    ).encode()
    prev = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": acc_a},
        files={"file": ("synth_mt.csv", csv_bytes, "text/csv")},
    )
    assert prev.status_code == 200
    batch_id = prev.json()["data"]["batch_id"]
    commit = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={acc_a}")
    assert commit.status_code == 200

    await _create_six_field_trade(client, acc_b, strategy="BetaOnly", result="MANUAL_CLOSE", net_pnl=10.0)

    sum_a = (await client.get(f"/api/v1/analytics/summary?account_id={acc_a}")).json()["data"]
    sum_b = (await client.get(f"/api/v1/analytics/summary?account_id={acc_b}")).json()["data"]

    assert sum_a["manual_trade_count"] == 2
    assert "AlphaEdge" in sum_a["strategies"]
    assert "DemoSecret" not in sum_a["strategies"]
    assert "BetaOnly" not in sum_a["strategies"]

    assert sum_b["manual_trade_count"] == 1
    assert "BetaOnly" in sum_b["strategies"]
    assert "AlphaEdge" not in sum_b["strategies"]

    # Cross-account isolation
    assert (await client.get(f"/api/v1/trades/{t_a1['id']}?account_id={acc_b}")).status_code == 404
    assert (
        await client.patch(
            f"/api/v1/trades/{t_a1['id']}?account_id={acc_b}", json={"net_pnl": 1.0}
        )
    ).status_code == 404
    assert (await client.delete(f"/api/v1/trades/{t_a1['id']}?account_id={acc_b}")).status_code == 404


@pytest.mark.asyncio
async def test_manual_and_legacy_edit_rules(client: AsyncClient):
    account_id = await _create_account(client, "Edit Rules Book")

    six_trade = await _create_six_field_trade(
        client, account_id, symbol="XAUUSD", trade_type="BUY", quantity=0.5,
        net_pnl=100.0, strategy="radar", result="TP",
    )
    legacy_trade = (
        await client.post(
            "/api/v1/trades/manual",
            json={
                "account_id": account_id,
                "date": "2026-05-04T10:00:00Z",
                "result": "WIN",
                "net_pnl": 60.0,
                "symbol": "BTCUSD",
            },
        )
    ).json()["data"]

    # Valid six-field edit (flips sign on MANUAL_CLOSE)
    patch_six = await client.patch(
        f"/api/v1/trades/{six_trade['id']}?account_id={account_id}",
        json={
            "symbol": "nas100",
            "trade_type": "sell",
            "quantity": 1.25,
            "net_pnl": -55.5,
            "strategy": "London Fade",
            "result": "MANUAL_CLOSE",
        },
    )
    assert patch_six.status_code == 200
    updated_six = patch_six.json()["data"]
    assert updated_six["symbol"] == "NAS100"
    assert updated_six["trade_type"] == "SELL"
    assert updated_six["quantity"] == 1.25
    assert updated_six["net_pnl"] == -55.5
    assert updated_six["strategy"] == "London Fade"
    assert updated_six["result"] == "MANUAL_CLOSE"
    assert updated_six["is_progress_eligible"] is True

    # Invalid six-field edits rejected
    assert (
        await client.patch(
            f"/api/v1/trades/{six_trade['id']}?account_id={account_id}",
            json={"result": "WIN"},
        )
    ).status_code == 400
    assert (
        await client.patch(
            f"/api/v1/trades/{six_trade['id']}?account_id={account_id}",
            json={"symbol": None},
        )
    ).status_code == 400

    # Legacy edit omitting result & date preserves original result and close_time
    patch_legacy = await client.patch(
        f"/api/v1/trades/{legacy_trade['id']}?account_id={account_id}",
        json={"net_pnl": -20.0, "symbol": "ETHUSD"},
    )
    assert patch_legacy.status_code == 200
    updated_legacy = patch_legacy.json()["data"]
    assert updated_legacy["net_pnl"] == -20.0
    assert updated_legacy["symbol"] == "ETHUSD"
    assert updated_legacy["result"] == "WIN"
    assert updated_legacy["close_time"] == legacy_trade["close_time"]

    # Marking six-field trade demo drops it from progress count
    mark_demo = await client.patch(
        f"/api/v1/trades/{six_trade['id']}?account_id={account_id}",
        json={"is_demo": True},
    )
    assert mark_demo.status_code == 200
    assert mark_demo.json()["data"]["is_progress_eligible"] is False
    summary = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert summary["manual_trade_count"] == 0


@pytest.mark.asyncio
async def test_repeated_file_tickets_preview_and_commit_counts(client: AsyncClient):
    account_id = await _create_account(client, "Duplicate Tickets Book")

    csv_content = (
        "Ticket,Open Time,Type,Size,Item,Open Price,Close Time,Close Price,Profit\n"
        "SYNTH-101,2026.05.05 09:00:00,buy,0.10,EURUSD,1.1000,2026.05.05 10:00:00,1.1020,20.00\n"
        "SYNTH-101,2026.05.05 09:00:00,buy,0.10,EURUSD,1.1000,2026.05.05 10:00:00,1.1020,20.00\n"
        "SYNTH-102,2026.05.05 11:00:00,sell,0.20,GBPUSD,1.2500,2026.05.05 12:00:00,1.2480,40.00\n"
    ).encode()

    prev_1 = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("repeated_tickets.csv", csv_content, "text/csv")},
    )
    assert prev_1.status_code == 200
    p1 = prev_1.json()["data"]
    assert p1["total_rows"] == 3
    assert p1["valid_rows"] == 2
    assert p1["duplicate_rows"] == 1
    assert p1["invalid_rows"] == 0
    assert p1["preview_trades"][1]["is_duplicate"] is True
    assert p1["preview_trades"][1]["is_valid"] is False

    commit_1 = await client.post(f"/api/v1/imports/{p1['batch_id']}/commit?account_id={account_id}")
    assert commit_1.status_code == 200
    c1 = commit_1.json()["data"]
    assert c1["imported_count"] == 2
    assert c1["skipped_duplicate_count"] == 1
    assert c1["failed_count"] == 0
    assert c1["status"] == "COMMITTED"

    # Re-uploading exact same file detects all 3 rows as duplicates
    prev_2 = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("repeated_tickets.csv", csv_content, "text/csv")},
    )
    assert prev_2.status_code == 200
    p2 = prev_2.json()["data"]
    assert p2["total_rows"] == 3
    assert p2["valid_rows"] == 0
    assert p2["duplicate_rows"] == 3
    assert any("already uploaded" in w.lower() for w in p2["warnings"])

    commit_2 = await client.post(f"/api/v1/imports/{p2['batch_id']}/commit?account_id={account_id}")
    assert commit_2.status_code == 200
    c2 = commit_2.json()["data"]
    assert c2["imported_count"] == 0
    assert c2["skipped_duplicate_count"] == 3
    assert c2["failed_count"] == 0


@pytest.mark.asyncio
async def test_synthetic_custom_journal_placeholder_masking(
    client: AsyncClient, db_session: AsyncSession
):
    account_id = await _create_account(client, "Custom Journal Masking Book")

    # 1. Synthetic Custom Journal CSV upload keeps placeholder fields NULL
    journal_csv = (
        "DATE,DAY,DIRECTION,RESULT,P/L\n"
        "2026-05-06,Wed,BUY,TP,120.50\n"
        "2026-05-07,Thu,SELL,SL,-30.25\n"
    ).encode()
    prev = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("synth_journal.csv", journal_csv, "text/csv")},
    )
    assert prev.status_code == 200
    batch_id = prev.json()["data"]["batch_id"]
    commit = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    assert commit.status_code == 200
    assert commit.json()["data"]["imported_count"] == 2

    # 2. Seed synthetic legacy custom journal placeholder row with fabricated fields
    placeholder = Trade(
        account_id=account_id,
        ticket="JRNL_SYNTH_0001",
        source="IMPORT",
        result=None,
        is_progress_eligible=False,
        is_demo=False,
        symbol="MANUAL_JOURNAL",
        trade_type="BUY",
        quantity=1.0,
        open_time=datetime(2026, 5, 8, 9, 0, tzinfo=UTC),
        open_price=100.0,
        stop_loss=95.0,
        take_profit=115.0,
        close_time=datetime(2026, 5, 8, 10, 0, tzinfo=UTC),
        close_price=110.0,
        duration_seconds=3600,
        commission=-1.0,
        taxes=-0.5,
        swap=-0.2,
        gross_pnl=99.0,
        net_pnl=97.3,
    )
    db_session.add(placeholder)
    await db_session.commit()
    await db_session.refresh(placeholder)

    # Single-trade & list responses mask all placeholder fields while keeping net_pnl & ticket
    detail = (
        await client.get(f"/api/v1/trades/{placeholder.id}?account_id={account_id}")
    ).json()["data"]
    assert detail["ticket"] == "JRNL_SYNTH_0001"
    assert detail["net_pnl"] == 97.3
    for masked_field in (
        "symbol",
        "trade_type",
        "quantity",
        "open_time",
        "open_price",
        "stop_loss",
        "take_profit",
        "close_price",
        "duration_seconds",
        "commission",
        "taxes",
        "swap",
        "gross_pnl",
    ):
        assert detail[masked_field] is None

    # Symbol / direction / search filters do not match masked MANUAL_JOURNAL or BUY values
    by_sym = (
        await client.get(f"/api/v1/trades?account_id={account_id}&symbol=MANUAL_JOURNAL")
    ).json()["data"]
    assert by_sym == []

    by_search = (
        await client.get(f"/api/v1/trades?account_id={account_id}&search=MANUAL_JOURNAL")
    ).json()["data"]
    assert by_search == []

    by_type = (
        await client.get(f"/api/v1/trades?account_id={account_id}&trade_type=BUY")
    ).json()["data"]
    assert all(t["ticket"] != "JRNL_SYNTH_0001" for t in by_type)

    # Analytics breakdowns sanitize masked placeholder to UNSPECIFIED / MANUAL
    sym_breakdown = (
        await client.get(f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension=symbol")
    ).json()["data"]
    assert all(item["key"] != "MANUAL_JOURNAL" for item in sym_breakdown)
    assert any(item["key"] == "UNSPECIFIED" and item["total_trades"] == 3 for item in sym_breakdown)

    dir_breakdown = (
        await client.get(f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension=direction")
    ).json()["data"]
    assert any(item["key"] == "MANUAL" and item["total_trades"] == 1 for item in dir_breakdown)

    # CSV export masks placeholder columns while preserving ticket and net_pnl
    csv_export = await client.get(f"/api/v1/trades/export?account_id={account_id}")
    assert csv_export.status_code == 200
    assert "MANUAL_JOURNAL" not in csv_export.text
    rows = list(csv.DictReader(io.StringIO(csv_export.text)))
    masked_row = next(r for r in rows if r["Ticket"] == "JRNL_SYNTH_0001")
    for col in (
        "Symbol",
        "Type",
        "Size",
        "Open Price",
        "Close Price",
        "Commission",
        "Swap",
        "Gross PnL",
    ):
        assert masked_row[col] == ""
    assert float(masked_row["Net PnL"]) == 97.3
