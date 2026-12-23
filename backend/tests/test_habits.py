import csv
import io
import sqlite3
from contextlib import closing

from alembic.config import Config

from alembic import command
from app.analytics.habits import words_pattern
from app.core.config import get_settings


async def _book(client, name: str = "Habits") -> str:
    res = await client.post(
        "/api/v1/accounts",
        json={"name": name, "currency": "INR", "source_timezone": "Asia/Kolkata"},
    )
    return res.json()["data"]["id"]


async def _habit(client, book: str, name: str, words: str | None = None) -> str:
    res = await client.post(
        "/api/v1/tags", json={"account_id": book, "name": name, "kind": "HABIT", "words": words}
    )
    assert res.status_code == 201
    assert res.json()["data"]["kind"] == "HABIT"
    return res.json()["data"]["id"]


async def _trade(client, book: str, pnl: float, day: int, **extra) -> str:
    res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": book,
            "symbol": "TCS",
            "trade_type": "BUY",
            "quantity": 1,
            "net_pnl": pnl,
            "strategy": "radar",
            "result": "TP" if pnl > 0 else "SL",
            "date": f"2026-03-{day:02d}T10:00:00Z",
            **extra,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["data"]["id"]


async def _report(client, book: str) -> dict:
    return (await client.get(f"/api/v1/analytics/habits?account_id={book}")).json()["data"]


def test_words_match_from_the_start_of_a_word():
    pattern = words_pattern("overtrad, fomo ,, ")
    assert pattern.search("Overtrading again")
    assert pattern.search("late, FOMO")
    assert not pattern.search("xfomo")
    assert words_pattern(" , ") is None
    assert words_pattern(None) is None


async def test_report_matches_a_hand_calculation(client):
    book = await _book(client)
    fomo = await _habit(client, book, "FOMO", "fomo")
    unused = await _habit(client, book, "Moved SL")
    await _trade(client, book, 100, 1)
    # Entered out of order: the report follows closing time.
    await _trade(client, book, -40, 3, tag_ids=[fomo])
    await _trade(client, book, 10, 2, tag_ids=[fomo])
    mention = await _trade(client, book, -25, 4, logic="pure fomo entry")

    report = await _report(client, book)
    assert report["net_pnl"] == 45
    assert [p["pnl"] for p in report["points"]] == [100, 10, -40, -25]
    first, second = report["habits"]
    assert (first["tag_id"], second["tag_id"]) == (fomo, unused)
    assert (first["trade_count"], first["net_pnl"], first["average_pnl"]) == (2, -30, -15)
    assert first["win_rate"] == 50
    assert first["positions"] == [1, 2]
    assert [m["trade_id"] for m in first["mentions"]] == [mention]
    assert (second["trade_count"], second["net_pnl"], second["win_rate"]) == (0, 0, None)


async def test_tagging_mentions_counts_each_trade_once_and_stays_in_the_book(client):
    book, other = await _book(client), await _book(client, "Other")
    fomo = await _habit(client, book, "FOMO", "fomo")
    mine = await _trade(client, book, -25, 4, logic="fomo")
    theirs = await _trade(client, other, -99, 4, logic="fomo")

    url = f"/api/v1/tags/{fomo}/trades?account_id={book}"
    assert (await client.post(url, json={"trade_ids": [mine, theirs]})).json()["data"]["added"] == 1
    assert (await client.post(url, json={"trade_ids": [mine]})).json()["data"]["added"] == 0
    [habit] = (await _report(client, book))["habits"]
    assert (habit["trade_count"], habit["net_pnl"], habit["mentions"]) == (1, -25, [])

    blocked = await client.post(
        f"/api/v1/tags/{fomo}/trades?account_id={other}", json={"trade_ids": [theirs]}
    )
    assert blocked.status_code == 404


async def test_a_label_is_not_a_habit_until_it_is_made_one(client):
    book = await _book(client)
    res = await client.post("/api/v1/tags", json={"account_id": book, "name": "Breakout"})
    tag = res.json()["data"]
    assert tag["kind"] == "LABEL"
    assert (await _report(client, book))["habits"] == []
    await client.patch(
        f"/api/v1/tags/{tag['id']}?account_id={book}", json={"kind": "HABIT", "words": "chased"}
    )
    [habit] = (await _report(client, book))["habits"]
    assert habit["words"] == "chased"


def test_migration_turns_recorded_mistakes_into_habits(tmp_path, monkeypatch):
    database = tmp_path / "old.db"
    monkeypatch.setattr(get_settings(), "SYNC_DATABASE_URL", f"sqlite:///{database}")
    config = Config("alembic.ini")
    command.upgrade(config, "b7f3c9d1a2e4")
    with closing(sqlite3.connect(database)) as db:

        def add(table: str, **values) -> None:
            # Fill the other required columns with a value of the right kind.
            for _, name, kind, required, default, _ in db.execute(f"PRAGMA table_info({table})"):
                if required and default is None and name not in values:
                    values[name] = "2026-01-01 00:00:00" if "DATE" in kind else 0
            names = ", ".join(values)
            marks = ", ".join("?" * len(values))
            db.execute(f"INSERT INTO {table} ({names}) VALUES ({marks})", list(values.values()))

        add("accounts", id="a", name="Book", currency="INR", source_timezone="UTC")
        for trade in ("t1", "t2"):
            add("trades", id=trade, account_id="a", ticket=trade, source="MANUAL")
            add("trade_annotations", trade_id=trade, mistake_category="FOMO_CHASING")
        db.commit()
    command.upgrade(config, "head")
    with closing(sqlite3.connect(database)) as db:
        assert db.execute("SELECT name, kind FROM tags").fetchall() == [("FOMO", "HABIT")]
        assert db.execute("SELECT count(*) FROM trade_tags").fetchone() == (2,)


async def test_export_holds_every_match_with_its_note_habits_and_tags(client):
    book = await _book(client)
    habit = await _habit(client, book, "FOMO")
    label = (
        await client.post("/api/v1/tags", json={"account_id": book, "name": "Morning"})
    ).json()["data"]["id"]
    for index in range(59):
        await _trade(client, book, 10, index % 27 + 1)
    tagged = await _trade(client, book, -5, 28, logic="=late, ₹ gone", tag_ids=[habit, label])

    res = await client.get(f"/api/v1/trades/export?account_id={book}")
    rows = list(csv.DictReader(io.StringIO(res.text)))
    assert len(rows) == 60  # more than the default page of 50
    row = rows[0]
    assert row["ID"] == tagged
    assert (row["Note"], row["Habits"], row["Tags"]) == ("'=late, ₹ gone", "FOMO", "Morning")
    assert (rows[1]["Note"], rows[1]["Habits"], rows[1]["Tags"]) == ("", "", "")

    only = await client.get(f"/api/v1/trades/export?account_id={book}&tag_id={habit}")
    assert [r["ID"] for r in csv.DictReader(io.StringIO(only.text))] == [tagged]
