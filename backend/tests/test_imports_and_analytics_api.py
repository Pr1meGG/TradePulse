import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_full_ingestion_and_analytics_flow(client: AsyncClient, synthetic_mt_xlsx: bytes):
    # 1. Create Account
    acc_res = await client.post(
        "/api/v1/accounts",
        json={
            "name": "Live MT5 Analytics Test",
            "broker": "IC Markets",
            "currency": "USD",
            "source_timezone": "UTC",
            "initial_balance": None,  # Nullable starting balance
        },
    )
    assert acc_res.status_code == 201
    account_id = acc_res.json()["data"]["id"]

    # 2. Upload file for preview
    files = {
        "file": (
            "sanitized_mt_trades.xlsx",
            synthetic_mt_xlsx,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }
    data = {"account_id": account_id}

    preview_res = await client.post("/api/v1/imports/preview", data=data, files=files)
    assert preview_res.status_code == 200
    preview_data = preview_res.json()["data"]
    batch_id = preview_data["batch_id"]

    assert preview_data["total_rows"] == 135
    assert preview_data["valid_rows"] == 135
    assert preview_data["duplicate_rows"] == 0
    assert preview_data["invalid_rows"] == 0
    assert len(preview_data["preview_trades"]) > 0

    # 3. Explicit Commit Confirmation
    commit_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    assert commit_res.status_code == 200
    commit_data = commit_res.json()["data"]
    assert commit_data["imported_count"] == 135
    assert commit_data["skipped_duplicate_count"] == 0
    assert commit_data["status"] == "COMMITTED"

    # 3b. Re-committing already committed batch should fail with 400
    recommit_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    assert recommit_res.status_code == 400

    # 4. Re-upload duplicate detection (idempotency)
    preview_dup_res = await client.post("/api/v1/imports/preview", data=data, files=files)
    assert preview_dup_res.status_code == 200
    dup_preview_data = preview_dup_res.json()["data"]
    assert dup_preview_data["total_rows"] == 135
    assert dup_preview_data["valid_rows"] == 0
    assert dup_preview_data["duplicate_rows"] == 135

    # 5. Verify Analytics Summary matches exact regression values
    summary_res = await client.get(f"/api/v1/analytics/summary?account_id={account_id}")
    assert summary_res.status_code == 200
    summary = summary_res.json()["data"]

    assert summary["total_trades"] == 135
    assert summary["winning_trades"] == 82
    assert summary["losing_trades"] == 52
    assert summary["breakeven_trades"] == 1
    assert summary["net_pnl"] == 101.40
    assert summary["gross_profit"] == 409.76
    assert summary["gross_loss"] == 308.36
    assert summary["win_rate"] == pytest.approx(60.7407, abs=1e-2)
    assert summary["profit_factor"] == pytest.approx(1.3288, abs=1e-3)
    assert summary["expectancy"] == pytest.approx(0.7511, abs=1e-3)
    assert summary["max_drawdown"] == -68.86
    assert summary["max_win_streak"] == 8
    assert summary["max_loss_streak"] == 5
    assert summary["best_trade"] == 30.00
    assert summary["worst_trade"] == -29.00
    assert summary["starting_balance"] is None
    assert summary["total_return_percentage"] is None

    # 6. Verify Equity Curve endpoint
    equity_res = await client.get(f"/api/v1/analytics/equity-curve?account_id={account_id}")
    assert equity_res.status_code == 200
    equity_points = equity_res.json()["data"]
    assert len(equity_points) == 135
    assert equity_points[-1]["cumulative_pnl"] == 101.40

    # 7. Verify Calendar endpoint
    cal_res = await client.get(
        f"/api/v1/analytics/calendar?account_id={account_id}&year=2025&month=5"
    )
    assert cal_res.status_code == 200
    cal_days = cal_res.json()["data"]
    assert len(cal_days) > 0

    # 8. Verify Breakdowns across multiple dimensions
    for dim in ["symbol", "direction", "day_of_week", "session", "duration"]:
        b_res = await client.get(
            f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension={dim}"
        )
        assert b_res.status_code == 200
        b_data = b_res.json()["data"]
        assert len(b_data) >= 1
        assert sum(b["total_trades"] for b in b_data) == 135

    # 9. Verify Distribution endpoint
    dist_res = await client.get(
        f"/api/v1/analytics/distribution?account_id={account_id}&num_bins=10"
    )
    assert dist_res.status_code == 200
    bins = dist_res.json()["data"]
    assert len(bins) == 10

    # 10. Query Trades with pagination and filtering
    trades_res = await client.get(f"/api/v1/trades?account_id={account_id}&page=1&page_size=10")
    assert trades_res.status_code == 200
    trades_data = trades_res.json()
    assert len(trades_data["data"]) == 10
    assert trades_data["meta"]["total_count"] == 135

    # Preserve WIN/LOSS/BREAKEVEN counts via rows and verify result filter buckets
    all_trades_res = await client.get(f"/api/v1/trades?account_id={account_id}&page=1&page_size=200")
    assert all_trades_res.status_code == 200
    all_rows = all_trades_res.json()["data"]
    assert len(all_rows) == 135
    assert sum(1 for row in all_rows if row["net_pnl"] > 0) == 82
    assert sum(1 for row in all_rows if row["net_pnl"] < 0) == 52
    assert sum(1 for row in all_rows if row["net_pnl"] == 0) == 1
    assert all(row["result"] is None for row in all_rows)

    unclassified_res = await client.get(f"/api/v1/trades?account_id={account_id}&result=UNCLASSIFIED")
    assert unclassified_res.status_code == 200
    assert unclassified_res.json()["meta"]["total_count"] == 135
    for exit_result in ("TP", "SL", "TRAILING_SL", "MANUAL_CLOSE"):
        empty_res = await client.get(f"/api/v1/trades?account_id={account_id}&result={exit_result}")
        assert empty_res.status_code == 200
        assert empty_res.json()["meta"]["total_count"] == 0

    trade_id = trades_data["data"][0]["id"]

    # 11. Create a Tag and Annotate trade
    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_id, "name": "Breakout Strategy", "color": "#10B981"},
    )
    assert tag_res.status_code == 201
    tag_id = tag_res.json()["data"]["id"]

    anno_res = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={
            "notes": "Followed plan on 15m hammer confirmation",
            "mistake_category": "NONE",
            "rating": 5,
            "tag_ids": [tag_id],
        },
    )
    assert anno_res.status_code == 200
    annotated_trade = anno_res.json()["data"]
    assert annotated_trade["annotation"]["notes"] == "Followed plan on 15m hammer confirmation"
    assert annotated_trade["annotation"]["rating"] == 5
    assert len(annotated_trade["tags"]) == 1
    assert annotated_trade["tags"][0]["name"] == "Breakout Strategy"

    # 12. Verify CSV Export endpoint
    export_res = await client.get(f"/api/v1/trades/export?account_id={account_id}")
    assert export_res.status_code == 200
    assert export_res.headers["content-type"].startswith("text/csv")
    csv_text = export_res.text
    assert "ID,Ticket,Symbol,Type,Strategy,Result,Size" in csv_text
    assert len(csv_text.splitlines()) == 136  # Header + 135 rows


@pytest.mark.asyncio
async def test_legacy_manual_results_and_unclassified_filter(client: AsyncClient):
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Legacy Result Check", "currency": "USD", "source_timezone": "UTC"},
    )
    assert acc_res.status_code == 201
    account_id = acc_res.json()["data"]["id"]

    win_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2025-05-10T10:00:00Z",
            "result": "WIN",
            "net_pnl": 100.0,
            "symbol": "EURUSD",
        },
    )
    assert win_res.status_code == 201
    assert win_res.json()["data"]["result"] == "WIN"

    loss_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2025-05-11T10:00:00Z",
            "result": "LOSS",
            "net_pnl": -50.0,
            "symbol": "GBPUSD",
        },
    )
    assert loss_res.status_code == 201
    assert loss_res.json()["data"]["result"] == "LOSS"

    tp_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "symbol": "XAUUSD",
            "trade_type": "BUY",
            "quantity": 0.1,
            "net_pnl": -20.0,
            "strategy": "radar",
            "result": "TP",
        },
    )
    assert tp_res.status_code == 201

    unclassified = await client.get(f"/api/v1/trades?account_id={account_id}&result=UNCLASSIFIED")
    assert unclassified.status_code == 200
    assert unclassified.json()["meta"]["total_count"] == 2
    assert {t["result"] for t in unclassified.json()["data"]} == {"WIN", "LOSS"}

    tp_filtered = await client.get(f"/api/v1/trades?account_id={account_id}&result=TP")
    assert tp_filtered.status_code == 200
    assert tp_filtered.json()["meta"]["total_count"] == 1
    assert tp_filtered.json()["data"][0]["result"] == "TP"

    for legacy_val in ("WIN", "LOSS", "BREAKEVEN"):
        bad_res = await client.get(f"/api/v1/trades?account_id={account_id}&result={legacy_val}")
        assert bad_res.status_code == 400

    summary = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert summary["winning_trades"] == 1
    assert summary["losing_trades"] == 2
    assert summary["exit_result_counts"]["UNCLASSIFIED"] == 2
    assert summary["exit_result_counts"]["TP"] == 1


@pytest.mark.asyncio
async def test_import_error_handling(client: AsyncClient):
    # Preview for non-existent account should return 404
    files = {"file": ("test.csv", b"ticket,profit\n1,10\n", "text/csv")}
    res = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": "non-existent-id"},
        files=files,
    )
    assert res.status_code == 404

    # Commit non-existent batch should return 404
    commit_res = await client.post(
        "/api/v1/imports/non-existent-batch/commit?account_id=non-existent-id"
    )
    assert commit_res.status_code == 404
