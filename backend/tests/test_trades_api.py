import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_trades_query_filters_and_sorting(client: AsyncClient, synthetic_mt_xlsx: bytes):
    # 1. Setup account and import data
    acc_res = await client.post(
        "/api/v1/accounts",
        json={
            "name": "Trade Filter Test Account",
            "broker": "RoboForex",
            "currency": "USD",
            "source_timezone": "UTC",
        },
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

    # 2. Test Pagination
    page1 = (await client.get(f"/api/v1/trades?account_id={account_id}&page=1&page_size=20")).json()
    assert len(page1["data"]) == 20
    assert page1["meta"]["total_count"] == 135
    assert page1["meta"]["page"] == 1

    page7 = (await client.get(f"/api/v1/trades?account_id={account_id}&page=7&page_size=20")).json()
    assert len(page7["data"]) == 15  # 135 - 120 = 15 on last page

    # 3. Test Sorting by net_pnl descending (best trade first)
    sort_pnl_desc = (
        await client.get(
            f"/api/v1/trades?account_id={account_id}&sort_by=net_pnl&sort_order=desc&page_size=5"
        )
    ).json()["data"]
    assert sort_pnl_desc[0]["net_pnl"] == 30.00

    # Test Sorting by net_pnl ascending (worst trade first)
    sort_pnl_asc = (
        await client.get(
            f"/api/v1/trades?account_id={account_id}&sort_by=net_pnl&sort_order=asc&page_size=5"
        )
    ).json()["data"]
    assert sort_pnl_asc[0]["net_pnl"] == -29.00

    # 4. Test Search by Ticket substring
    search_res = (
        await client.get(f"/api/v1/trades?account_id={account_id}&search=41000001")
    ).json()
    assert len(search_res["data"]) == 1
    assert search_res["data"][0]["ticket"] == "41000001"
    assert search_res["data"][0]["net_pnl"] == 30.00

    # 5. Single Trade Retrieval
    trade_id = search_res["data"][0]["id"]
    single_res = await client.get(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    assert single_res.status_code == 200
    assert single_res.json()["data"]["id"] == trade_id
    assert single_res.json()["data"]["ticket"] == "41000001"

    # Single Trade 404 for non-existent trade
    bad_trade_res = await client.get(f"/api/v1/trades/non-existent-trade-id?account_id={account_id}")
    assert bad_trade_res.status_code == 404

    # 6. Annotations Update and Tagging
    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_id, "name": "Best Winner", "color": "#10B981"},
    )
    tag_id = tag_res.json()["data"]["id"]

    anno_res = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={
            "notes": "Top trade of the month, flawless execution",
            "rating": 5,
            "mistake_category": "NONE",
            "tag_ids": [tag_id],
        },
    )
    assert anno_res.status_code == 200
    updated_trade = anno_res.json()["data"]
    assert updated_trade["annotation"]["notes"] == "Top trade of the month, flawless execution"
    assert len(updated_trade["tags"]) == 1
    assert updated_trade["tags"][0]["id"] == tag_id

    # 7. Query by Tag Filter
    tag_filtered = (
        await client.get(f"/api/v1/trades?account_id={account_id}&tag_id={tag_id}")
    ).json()
    assert tag_filtered["meta"]["total_count"] == 1
    assert tag_filtered["data"][0]["id"] == trade_id

    # 8. Verify Swap is explicitly null in API responses for trades without Swap column
    assert search_res["data"][0]["swap"] is None
    assert single_res.json()["data"]["swap"] is None
    for t in page1["data"]:
        assert t["swap"] is None


@pytest.mark.asyncio
async def test_trades_explicit_swap_preservation(client: AsyncClient):
    """Verify that trades with explicit 0.0 and non-zero Swap columns retain those values in API."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={
            "name": "Explicit Swap Account",
            "broker": "IC Markets",
            "currency": "USD",
            "source_timezone": "UTC",
        },
    )
    account_id = acc_res.json()["data"]["id"]

    csv_with_swap = (
        "Ticket,Open Time,Type,Size,Item,Open Price,S / L,T / P,Close Time,Close Price,Commission,Taxes,Swap,Profit\n"
        "99001,2025.05.14 10:00:00,buy,0.10,XAUUSD,2350.00,0.00,0.00,2025.05.14 11:00:00,2360.00,-0.50,0.00,0.00,10.00\n"
        "99002,2025.05.14 10:00:00,buy,0.10,XAUUSD,2350.00,0.00,0.00,2025.05.14 11:00:00,2360.00,-0.50,0.00,-1.75,10.00\n"
    ).encode("utf-8")

    files = {
        "file": (
            "trades_swap.csv",
            csv_with_swap,
            "text/csv",
        )
    }
    preview_res = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files=files,
    )
    batch_id = preview_res.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")

    trades_res = await client.get(f"/api/v1/trades?account_id={account_id}&sort_by=ticket&sort_order=asc")
    trades = trades_res.json()["data"]
    assert len(trades) == 2

    # Ticket 99001 has explicit 0.0 swap
    assert trades[0]["ticket"] == "99001"
    assert trades[0]["swap"] == 0.0
    assert trades[0]["net_pnl"] == 9.50

    # Ticket 99002 has explicit -1.75 swap
    assert trades[1]["ticket"] == "99002"
    assert trades[1]["swap"] == -1.75
    assert trades[1]["net_pnl"] == 7.75

    # CSV Export test with swap
    export_res = await client.get(f"/api/v1/trades/export?account_id={account_id}&format=csv")
    csv_text = export_res.text
    assert "99001,XAUUSD,BUY" in csv_text
    assert "0.00,10.00,9.50" in csv_text
    assert "99002,XAUUSD,BUY" in csv_text
    assert "-1.75,10.00,7.75" in csv_text

