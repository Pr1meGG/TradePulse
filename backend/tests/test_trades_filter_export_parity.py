import csv
import io
from datetime import UTC, datetime
from urllib.parse import urlencode

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.trade import Trade


async def _create_account(client: AsyncClient, name: str) -> str:
    res = await client.post(
        "/api/v1/accounts",
        json={"name": name, "currency": "INR", "source_timezone": "UTC"},
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


async def _create_six_field_trade(
    client: AsyncClient,
    account_id: str,
    *,
    symbol: str,
    trade_type: str,
    quantity: float,
    net_pnl: float,
    strategy: str,
    result: str,
    date: str | None = None,
    logic: str | None = None,
    is_demo: bool = False,
) -> dict:
    payload: dict = {
        "account_id": account_id,
        "symbol": symbol,
        "trade_type": trade_type,
        "quantity": quantity,
        "net_pnl": net_pnl,
        "strategy": strategy,
        "result": result,
        "is_demo": is_demo,
    }
    if date is not None:
        payload["date"] = date
    if logic is not None:
        payload["logic"] = logic
    res = await client.post("/api/v1/trades/manual", json=payload)
    assert res.status_code == 201
    return res.json()["data"]


async def _assert_list_export_parity(
    client: AsyncClient,
    params: dict[str, object],
    *,
    expected_ids: list[str] | None = None,
    expected_total_count: int | None = None,
) -> tuple[list[dict], list[dict]]:
    query = urlencode({k: v for k, v in params.items() if v is not None})
    list_res = await client.get(f"/api/v1/trades?{query}")
    assert list_res.status_code == 200
    list_body = list_res.json()
    list_rows = list_body["data"]
    list_ids = [row["id"] for row in list_rows]

    export_res = await client.get(f"/api/v1/trades/export?{query}")
    assert export_res.status_code == 200
    assert export_res.headers["content-type"].startswith("text/csv")
    csv_rows = list(csv.DictReader(io.StringIO(export_res.text)))
    csv_ids = [row["ID"] for row in csv_rows]

    assert csv_ids == list_ids

    if expected_ids is not None:
        assert list_ids == expected_ids
        assert csv_ids == expected_ids
    if expected_total_count is not None:
        assert list_body["meta"]["total_count"] == expected_total_count

    return list_rows, csv_rows


@pytest.mark.asyncio
async def test_result_filter_and_search_independent_of_pnl_sign_with_export_parity(
    client: AsyncClient,
):
    account_id = await _create_account(client, "Parity Sign Independence")

    tp_neg = await _create_six_field_trade(
        client, account_id,
        symbol="BTCUSD", trade_type="BUY", quantity=0.2, net_pnl=-120.5,
        strategy="radar", result="TP", date="2026-05-01T10:00:00Z",
    )
    sl_pos = await _create_six_field_trade(
        client, account_id,
        symbol="ETHUSD", trade_type="SELL", quantity=0.5, net_pnl=340.25,
        strategy="ORB Scalp", result="SL", date="2026-05-01T11:00:00Z",
    )
    tsl_zero = await _create_six_field_trade(
        client, account_id,
        symbol="SOLUSD", trade_type="BUY", quantity=1.0, net_pnl=0.0,
        strategy="radar", result="TRAILING_SL", date="2026-05-01T12:00:00Z",
    )
    mc_pos = await _create_six_field_trade(
        client, account_id,
        symbol="XAUUSD", trade_type="BUY", quantity=0.1, net_pnl=55.0,
        strategy="VWAP Reclaim", result="MANUAL_CLOSE", date="2026-05-01T13:00:00Z",
    )
    mc_neg = await _create_six_field_trade(
        client, account_id,
        symbol="EURUSD", trade_type="SELL", quantity=0.3, net_pnl=-18.75,
        strategy="VWAP Reclaim", result="MANUAL_CLOSE", date="2026-05-01T14:00:00Z",
    )

    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "result": "TP"},
        expected_ids=[tp_neg["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "result": "SL"},
        expected_ids=[sl_pos["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "result": "TRAILING_SL"},
        expected_ids=[tsl_zero["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "result": "MANUAL_CLOSE", "sort_by": "close_time", "sort_order": "asc"},
        expected_ids=[mc_pos["id"], mc_neg["id"]],
        expected_total_count=2,
    )

    # Result alias searches match regardless of P&L sign
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "trailing sl"},
        expected_ids=[tsl_zero["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "manual close", "sort_by": "close_time", "sort_order": "asc"},
        expected_ids=[mc_pos["id"], mc_neg["id"]],
        expected_total_count=2,
    )


@pytest.mark.asyncio
async def test_legacy_results_placeholders_and_invalid_result_validation(
    client: AsyncClient, db_session: AsyncSession
):
    account_id = await _create_account(client, "Parity Legacy & Placeholder")

    tp_trade = await _create_six_field_trade(
        client, account_id,
        symbol="INFY", trade_type="BUY", quantity=1.0, net_pnl=100.0,
        strategy="radar", result="TP", date="2026-05-02T09:00:00Z",
    )
    legacy_win = (
        await client.post(
            "/api/v1/trades/manual",
            json={
                "account_id": account_id,
                "date": "2026-05-02T10:00:00Z",
                "result": "WIN",
                "net_pnl": 75.0,
                "symbol": "TCS",
            },
        )
    ).json()["data"]
    legacy_loss = (
        await client.post(
            "/api/v1/trades/manual",
            json={
                "account_id": account_id,
                "date": "2026-05-02T11:00:00Z",
                "result": "LOSS",
                "net_pnl": -25.0,
            },
        )
    ).json()["data"]

    placeholder = Trade(
        account_id=account_id,
        ticket="JRNL_PARITY_01",
        source="IMPORT",
        result=None,
        symbol="MANUAL_JOURNAL",
        trade_type="BUY",
        quantity=1.0,
        open_time=datetime(2026, 5, 2, 11, 30, tzinfo=UTC),
        open_price=10.0,
        close_time=datetime(2026, 5, 2, 12, 0, tzinfo=UTC),
        close_price=12.0,
        net_pnl=40.0,
    )
    db_session.add(placeholder)
    await db_session.commit()
    await db_session.refresh(placeholder)

    # All legacy WIN/LOSS and NULL result rows fall into UNCLASSIFIED; TP stays excluded
    rows, csv_rows = await _assert_list_export_parity(
        client,
        {"account_id": account_id, "result": "UNCLASSIFIED", "sort_by": "close_time", "sort_order": "asc"},
        expected_ids=[legacy_win["id"], legacy_loss["id"], placeholder.id],
        expected_total_count=3,
    )
    assert [r["result"] for r in rows] == ["WIN", "LOSS", None]
    assert csv_rows[-1]["Symbol"] == ""
    assert csv_rows[-1]["Type"] == ""
    assert float(csv_rows[-1]["Net PnL"]) == 40.0

    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "unclassified", "sort_by": "close_time", "sort_order": "asc"},
        expected_ids=[legacy_win["id"], legacy_loss["id"], placeholder.id],
        expected_total_count=3,
    )

    # Placeholder masked fields never match symbol/side/search
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "symbol": "MANUAL_JOURNAL"},
        expected_ids=[],
        expected_total_count=0,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "trade_type": "BUY"},
        expected_ids=[tp_trade["id"]],
        expected_total_count=1,
    )

    # Invalid/legacy result query values rejected with 400 on both endpoints
    for bad in ("WIN", "LOSS", "BREAKEVEN", "BOGUS"):
        assert (await client.get(f"/api/v1/trades?account_id={account_id}&result={bad}")).status_code == 400
        assert (await client.get(f"/api/v1/trades/export?account_id={account_id}&result={bad}")).status_code == 400


@pytest.mark.asyncio
async def test_inclusive_dates_combined_filters_tags_and_account_isolation(
    client: AsyncClient,
):
    acc_a = await _create_account(client, "Parity Alpha")
    acc_b = await _create_account(client, "Parity Beta")

    tag_a = (
        await client.post("/api/v1/tags", json={"account_id": acc_a, "name": "A+ Setup", "color": "#10B981"})
    ).json()["data"]
    tag_b = (
        await client.post("/api/v1/tags", json={"account_id": acc_b, "name": "A+ Setup", "color": "#3B82F6"})
    ).json()["data"]

    before_day = await _create_six_field_trade(
        client, acc_a,
        symbol="RELIANCE", trade_type="BUY", quantity=1.0, net_pnl=100.0,
        strategy="VWAP Reclaim", result="TP", date="2026-05-09T23:59:59Z",
    )
    start_day = await _create_six_field_trade(
        client, acc_a,
        symbol="RELIANCE", trade_type="BUY", quantity=1.0, net_pnl=200.0,
        strategy="  vwap reclaim  ", result="TP", date="2026-05-10T00:00:00Z",
        logic="Clean VWAP reclaim entry",
    )
    end_day = await _create_six_field_trade(
        client, acc_a,
        symbol="RELIANCE", trade_type="BUY", quantity=2.0, net_pnl=-50.0,
        strategy="VWAP Reclaim", result="TP", date="2026-05-10T23:59:59Z",
    )
    wrong_side = await _create_six_field_trade(
        client, acc_a,
        symbol="RELIANCE", trade_type="SELL", quantity=1.0, net_pnl=90.0,
        strategy="VWAP Reclaim", result="TP", date="2026-05-10T12:00:00Z",
    )
    after_day = await _create_six_field_trade(
        client, acc_a,
        symbol="RELIANCE", trade_type="BUY", quantity=1.0, net_pnl=300.0,
        strategy="VWAP Reclaim", result="TP", date="2026-05-11T00:00:00Z",
    )

    other_acc_trade = await _create_six_field_trade(
        client, acc_b,
        symbol="RELIANCE", trade_type="BUY", quantity=1.0, net_pnl=500.0,
        strategy="VWAP Reclaim", result="TP", date="2026-05-10T12:00:00Z",
    )

    for t in (before_day, start_day, end_day, wrong_side, after_day):
        res = await client.patch(
            f"/api/v1/trades/{t['id']}/annotations?account_id={acc_a}",
            json={"tag_ids": [tag_a["id"]]},
        )
        assert res.status_code == 200
    await client.patch(
        f"/api/v1/trades/{other_acc_trade['id']}/annotations?account_id={acc_b}",
        json={"tag_ids": [tag_b["id"]]},
    )

    # Inclusive UTC single-day bounds include 00:00:00Z and 23:59:59Z, excluding May 9 & May 11
    await _assert_list_export_parity(
        client,
        {
            "account_id": acc_a,
            "start_date": "2026-05-10T00:00:00.000Z",
            "end_date": "2026-05-10T23:59:59.999999Z",
            "symbol": "reliance",
            "trade_type": "BUY",
            "result": "TP",
            "strategy": "vwap reclaim",
            "tag_id": tag_a["id"],
            "sort_by": "close_time",
            "sort_order": "asc",
        },
        expected_ids=[start_day["id"], end_day["id"]],
        expected_total_count=2,
    )

    # Combined with search matching annotation notes narrows to start_day only
    await _assert_list_export_parity(
        client,
        {
            "account_id": acc_a,
            "start_date": "2026-05-10T00:00:00.000Z",
            "end_date": "2026-05-10T23:59:59.999999Z",
            "result": "TP",
            "tag_id": tag_a["id"],
            "search": "clean vwap",
        },
        expected_ids=[start_day["id"]],
        expected_total_count=1,
    )

    # Cross-account tag_id yields 0 matches in Account A
    await _assert_list_export_parity(
        client,
        {"account_id": acc_a, "tag_id": tag_b["id"]},
        expected_ids=[],
        expected_total_count=0,
    )

    # Account B sees only its own trade
    await _assert_list_export_parity(
        client,
        {"account_id": acc_b, "tag_id": tag_b["id"]},
        expected_ids=[other_acc_trade["id"]],
        expected_total_count=1,
    )

    # Strategies endpoint is account-scoped and case-insensitively deduplicated
    strat_a = (await client.get(f"/api/v1/trades/strategies?account_id={acc_a}")).json()["data"]
    assert strat_a == ["VWAP Reclaim"]


@pytest.mark.asyncio
async def test_special_chars_like_escaping_search_and_csv_formula_parity(
    client: AsyncClient,
):
    account_id = await _create_account(client, "Parity Special Chars")

    pct_trade = await _create_six_field_trade(
        client, account_id,
        symbol="SPX_50%", trade_type="BUY", quantity=0.1, net_pnl=10.0,
        strategy="100%_Edge\\V1", result="TP", date="2026-05-03T10:00:00Z",
        logic="Matched 50% retracement",
    )
    formula_trade = await _create_six_field_trade(
        client, account_id,
        symbol="=HYPERLINK(A1)", trade_type="SELL", quantity=0.2, net_pnl=-15.0,
        strategy="+CMD|calc", result="SL", date="2026-05-03T11:00:00Z",
        logic="A,BC \"quoted\" note",
    )
    plain_trade = await _create_six_field_trade(
        client, account_id,
        symbol="NIFTY", trade_type="BUY", quantity=0.5, net_pnl=25.0,
        strategy="Plain", result="TP", date="2026-05-03T12:00:00Z",
        logic="Plain X50Y note",
    )

    tag = (
        await client.post("/api/v1/tags", json={"account_id": account_id, "name": "Tag_Under%", "color": "#F59E0B"})
    ).json()["data"]
    await client.patch(
        f"/api/v1/trades/{pct_trade['id']}/annotations?account_id={account_id}",
        json={"tag_ids": [tag["id"]], "mistake_category": "RISK_100%"},
    )

    # Literal LIKE wildcards %, _, \ only match rows containing those characters
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "%"},
        expected_ids=[pct_trade["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "_"},
        expected_ids=[pct_trade["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "\\"},
        expected_ids=[pct_trade["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "_50%"},
        expected_ids=[pct_trade["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "_50"},
        expected_ids=[pct_trade["id"]],
        expected_total_count=1,
    )

    # Search by mistake_category, tag name, and ticket substring
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "RISK_100%"},
        expected_ids=[pct_trade["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "Tag_Under%"},
        expected_ids=[pct_trade["id"]],
        expected_total_count=1,
    )
    await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": plain_trade["ticket"]},
        expected_ids=[plain_trade["id"]],
        expected_total_count=1,
    )

    # Export neutralizes formula cells while keeping ID parity and stored API values intact
    list_rows, csv_rows = await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "HYPERLINK"},
        expected_ids=[formula_trade["id"]],
        expected_total_count=1,
    )
    assert list_rows[0]["symbol"] == "=HYPERLINK(A1)"
    assert list_rows[0]["strategy"] == "+CMD|calc"
    assert csv_rows[0]["Symbol"] == "'=HYPERLINK(A1)"
    assert csv_rows[0]["Strategy"] == "'+CMD|calc"


@pytest.mark.asyncio
async def test_pagination_deterministic_sort_and_zero_matches_export_parity(
    client: AsyncClient,
):
    account_id = await _create_account(client, "Parity Pagination")

    created = []
    for idx in range(7):
        t = await _create_six_field_trade(
            client, account_id,
            symbol=f"SYM{idx}",
            trade_type="BUY" if idx % 2 == 0 else "SELL",
            quantity=1.0,
            net_pnl=float((idx % 3) * 10),
            strategy="radar",
            result="TP" if idx < 5 else "SL",
            # Deliberately share identical close_time to verify deterministic tie-break
            date="2026-05-05T10:00:00Z",
        )
        created.append(t)

    # Page 1 and Page 2 with page_size=3 under tied close_time + net_pnl sorts
    p1_rows, _ = await _assert_list_export_parity(
        client,
        {"account_id": account_id, "sort_by": "net_pnl", "sort_order": "desc", "page": 1, "page_size": 3},
        expected_total_count=7,
    )
    p2_rows, _ = await _assert_list_export_parity(
        client,
        {"account_id": account_id, "sort_by": "net_pnl", "sort_order": "desc", "page": 2, "page_size": 3},
        expected_total_count=7,
    )
    p3_rows, _ = await _assert_list_export_parity(
        client,
        {"account_id": account_id, "sort_by": "net_pnl", "sort_order": "desc", "page": 3, "page_size": 3},
        expected_total_count=7,
    )

    p1_ids = [r["id"] for r in p1_rows]
    p2_ids = [r["id"] for r in p2_rows]
    p3_ids = [r["id"] for r in p3_rows]
    assert len(p1_ids) == 3 and len(p2_ids) == 3 and len(p3_ids) == 1
    combined_ids = p1_ids + p2_ids + p3_ids
    assert len(set(combined_ids)) == 7

    # Unpaginated export matches full sorted order across all pages
    full_export = await client.get(
        f"/api/v1/trades/export?account_id={account_id}&sort_by=net_pnl&sort_order=desc"
    )
    assert full_export.status_code == 200
    full_csv_ids = [r["ID"] for r in csv.DictReader(io.StringIO(full_export.text))]
    assert full_csv_ids == combined_ids

    # Zero-matches parity
    _, empty_csv = await _assert_list_export_parity(
        client,
        {"account_id": account_id, "search": "DOES_NOT_EXIST_XYZ"},
        expected_ids=[],
        expected_total_count=0,
    )
    assert empty_csv == []
