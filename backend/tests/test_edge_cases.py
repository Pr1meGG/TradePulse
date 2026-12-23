"""Requests that used to fail with a 500, or change what they should not."""

import pytest

from tests.test_import_edge_cases import book

TRADE = {
    "date": "2025-06-05T10:00:00Z",
    "result": "TP",
    "net_pnl": 50.0,
    "symbol": "NIFTY",
    "trade_type": "BUY",
    "quantity": 1,
    "strategy": "radar",
}


async def add(client, account_id: str, **changes) -> dict:
    made = await client.post(
        "/api/v1/trades/manual", json={"account_id": account_id, **TRADE, **changes}
    )
    assert made.status_code == 201, made.text
    return made.json()["data"]


@pytest.mark.parametrize("field", ["net_pnl", "result", "close_time", "date", "symbol", "is_demo"])
async def test_clearing_a_field_never_breaks_a_trade(client, field):
    account = await book(client)
    trade = await add(client, account)
    url = f"/api/v1/trades/{trade['id']}?account_id={account}"
    reply = await client.patch(url, json={field: None})
    assert reply.status_code in (200, 400, 422)
    kept = (await client.get(url)).json()["data"]
    assert (kept["net_pnl"], kept["close_time"]) == (trade["net_pnl"], trade["close_time"])


async def test_a_trade_is_read_only_through_its_own_book(client):
    mine, other = await book(client), await book(client)
    trade = await add(client, mine)
    assert (await client.get(f"/api/v1/trades/{trade['id']}")).status_code == 422
    found = await client.get(f"/api/v1/trades/{trade['id']}", params={"account_id": other})
    assert found.status_code == 404


async def test_drawdown_is_measured_from_the_high_it_fell_from(client):
    made = await client.post(
        "/api/v1/accounts",
        json={"name": "Drawdown", "initial_balance": 1000, "source_timezone": "UTC"},
    )
    account = made.json()["data"]["id"]
    for day, amount in enumerate([1000, -500, 3000], start=1):
        await add(client, account, date=f"2025-06-0{day}T10:00:00Z", net_pnl=amount)
    found = await client.get("/api/v1/analytics/summary", params={"account_id": account})
    assert found.json()["data"]["max_drawdown"] == -500
    assert found.json()["data"]["max_drawdown_percentage"] == 25.0  # 500 of 2,000, not of 4,500


async def test_a_broker_can_be_cleared(client):
    account = await book(client)
    url = f"/api/v1/accounts/{account}"
    await client.patch(url, json={"broker": "MT5"})
    await client.patch(url, json={"plan": "Two trades a day"})
    assert (await client.get(url)).json()["data"]["broker"] == "MT5"
    await client.patch(url, json={"broker": None})
    assert (await client.get(url)).json()["data"]["broker"] is None


@pytest.mark.parametrize("year", ["0001", "9999"])
async def test_far_away_dates(client, year):
    account = await book(client)
    refused = await client.post(
        "/api/v1/trades/manual",
        json={"account_id": account, **TRADE, "date": f"{year}-01-01T00:00:00Z"},
    )
    assert refused.status_code == 422
    listed = await client.get(
        "/api/v1/trades",
        params={"account_id": account, "start_date": f"{year}-01-01T00:00:00+05:30"},
    )
    assert listed.status_code == 200


async def test_an_unknown_breakdown_is_refused(client):
    account = await book(client)
    reply = await client.get(
        "/api/v1/analytics/breakdowns", params={"account_id": account, "dimension": "moon"}
    )
    assert reply.status_code == 422


async def test_huge_amounts_a_few_paise_apart_still_chart(client):
    account = await book(client)
    for amount in (9_999_999_999_999.01, 9_999_999_999_999.02):
        await add(client, account, net_pnl=amount)
    reply = await client.get("/api/v1/analytics/distribution", params={"account_id": account})
    assert reply.status_code == 200
