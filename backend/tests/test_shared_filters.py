"""Every analytics figure must count exactly the trades the ledger lists for the same filters."""

import pytest


@pytest.fixture
async def book(client):
    account = await client.post(
        "/api/v1/accounts",
        json={"name": "Shared filters", "currency": "INR", "source_timezone": "Asia/Kolkata"},
    )
    account_id = account.json()["data"]["id"]
    habit = await client.post(
        "/api/v1/tags", json={"account_id": account_id, "name": "FOMO", "kind": "HABIT"}
    )
    habit_id = habit.json()["data"]["id"]
    rows = [
        ("TCS", "BUY", "radar", "TP", 100, 1, "clean", []),
        ("TCS", "SELL", "radar", "SL", -40, 2, "chased it", [habit_id]),
        ("ITC", "BUY", "Breakout", "SL", -30, 3, "", []),
        ("ITC", "SELL", "Breakout", "TRAILING_SL", 25, 20, "chased again", [habit_id]),
        ("LT", "BUY", "radar", "MANUAL_CLOSE", 5, 21, "", []),
    ]
    for symbol, side, strategy, result, pnl, day, note, tags in rows:
        res = await client.post(
            "/api/v1/trades/manual",
            json={
                "account_id": account_id,
                "symbol": symbol,
                "trade_type": side,
                "quantity": 1,
                "net_pnl": pnl,
                "strategy": strategy,
                "result": result,
                "date": f"2026-03-{day:02d}T10:00:00Z",
                "logic": note,
                "tag_ids": tags,
            },
        )
        assert res.status_code == 201, res.text
    return account_id, habit_id


@pytest.mark.parametrize(
    ("filters", "expected"),
    [
        ({}, [100, -40, -30, 25, 5]),
        ({"symbol": "tcs"}, [100, -40]),
        ({"trade_type": "SELL"}, [-40, 25]),
        ({"strategy": "RADAR"}, [100, -40, 5]),
        ({"result": "SL"}, [-40, -30]),
        ({"tag_id": "habit"}, [-40, 25]),
        ({"search": "chased"}, [-40, 25]),
        ({"start_date": "2026-03-02T00:00:00Z", "end_date": "2026-03-20T00:00:00Z"}, [-40, -30]),
        ({"strategy": "radar", "result": "SL", "search": "chased"}, [-40]),
        ({"symbol": "NONE"}, []),
    ],
)
async def test_every_figure_counts_the_trades_the_ledger_lists(client, book, filters, expected):
    account_id, habit_id = book
    params = {"account_id": account_id, **filters}
    if "tag_id" in params:
        params["tag_id"] = habit_id

    async def read(path, **extra):
        res = await client.get(f"/api/v1/{path}", params={**params, **extra})
        assert res.status_code == 200, res.text
        return res.json()["data"]

    total = sum(expected)
    listed = await read("trades", sort_order="asc")
    assert [row["net_pnl"] for row in listed] == expected

    summary = await read("analytics/summary")
    assert (summary["total_trades"], summary["net_pnl"]) == (len(expected), total)
    # Progress to 100 belongs to the book, so a filter leaves it alone.
    assert summary["manual_trade_count"] == 5

    assert [p["trade_pnl"] for p in await read("analytics/equity-curve")] == expected
    assert [p["pnl"] for p in (await read("analytics/habits"))["points"]] == expected
    for dimension in ("symbol", "direction", "day_of_week", "result", "strategy"):
        groups = await read("analytics/breakdowns", dimension=dimension)
        assert sum(g["total_trades"] for g in groups) == len(expected)
        assert sum(g["net_pnl"] for g in groups) == total
    days = await read("analytics/calendar", year=2026, month=3)
    assert sum(day["total_trades"] for day in days) == len(expected)
    assert sum(b["count"] for b in await read("analytics/distribution")) == len(expected)


async def test_filters_stay_inside_the_book_and_reject_unknown_results(client, book):
    account_id, habit_id = book
    other = await client.post("/api/v1/accounts", json={"name": "Other", "currency": "INR"})
    other_id = other.json()["data"]["id"]
    res = await client.get(
        "/api/v1/analytics/summary", params={"account_id": other_id, "tag_id": habit_id}
    )
    assert res.json()["data"]["total_trades"] == 0
    bad = await client.get(
        "/api/v1/analytics/equity-curve", params={"account_id": account_id, "result": "MOON"}
    )
    assert bad.status_code == 400


async def test_a_book_keeps_its_trading_plan_until_it_is_cleared(client, book):
    url = f"/api/v1/accounts/{book[0]}"
    saved = await client.patch(url, json={"plan": "  Two trades a day\nStop after two losses "})
    assert saved.json()["data"]["plan"] == "Two trades a day\nStop after two losses"
    renamed = await client.patch(url, json={"name": "Renamed"})
    assert renamed.json()["data"]["plan"].startswith("Two trades")
    cleared = await client.patch(url, json={"plan": ""})
    assert cleared.json()["data"]["plan"] is None
