"""Files that used to import wrong amounts, wrong days or the wrong trades. All made up."""

import asyncio
import io
import time
from datetime import datetime

import pytest
from openpyxl import Workbook

from app.core.exceptions import DomainException
from app.ingestion.mt4_mt5_parser import MT4MT5Parser
from app.ingestion.normalizer import ValueNormalizer
from app.services.import_service import ImportService

HEAD = "DATE,DAY,OUTCOME,RESULT,P/L\n"


async def book(client, timezone="Asia/Kolkata") -> str:
    made = await client.post(
        "/api/v1/accounts", json={"name": f"Book {time.time_ns()}", "source_timezone": timezone}
    )
    return made.json()["data"]["id"]


async def load(client, account_id: str, name: str, content: str | bytes) -> dict:
    """Preview and commit a file. Returns both answers."""
    raw = content.encode() if isinstance(content, str) else content
    preview = await client.post(
        "/api/v1/imports/preview", data={"account_id": account_id}, files={"file": (name, raw)}
    )
    assert preview.status_code == 200, preview.text
    batch = preview.json()["data"]["batch_id"]
    done = await client.post(f"/api/v1/imports/{batch}/commit", params={"account_id": account_id})
    return {"preview": preview.json()["data"], **done.json()["data"]}


async def net(client, account_id: str) -> tuple[int, float]:
    found = (
        await client.get("/api/v1/analytics/summary", params={"account_id": account_id})
    ).json()["data"]
    return found["total_trades"], found["net_pnl"]


def journal(**sheets) -> bytes:
    workbook = Workbook()
    workbook.remove(workbook.active)
    for title, rows in sheets.items():
        sheet = workbook.create_sheet(title)
        sheet.append(["DATE", "DAY", "OUTCOME", "RESULT", "P/L"])
        for row in rows:
            sheet.append(row)
    out = io.BytesIO()
    workbook.save(out)
    return out.getvalue()


async def test_next_months_file_is_new_trades(client):
    account = await book(client)
    await load(
        client, account, "may.csv", HEAD + "2025-05-05,,Buy,TP,100\n2025-05-06,,Buy,SL,-50\n"
    )
    june = await load(
        client, account, "june.csv", HEAD + "2025-06-05,,Buy,TP,100\n2025-06-06,,Buy,SL,-50\n"
    )
    assert june["imported_count"] == 2
    assert await net(client, account) == (4, 100)


async def test_a_row_added_at_the_top_is_the_only_new_trade(client):
    account = await book(client)
    rows = "2025-06-05,,Buy,TP,100\n2025-06-06,,Buy,TP,250\n"
    await load(client, account, "a.csv", HEAD + rows)
    again = await load(client, account, "a.csv", HEAD + "2025-06-04,,Buy,TP,100\n" + rows)
    assert (again["imported_count"], again["skipped_duplicate_count"]) == (1, 2)
    assert await net(client, account) == (3, 450)


async def test_equal_trades_on_one_day_and_on_two_sheets_all_count(client):
    account = await book(client)
    day = datetime(2025, 6, 5)
    row = [day, None, "Buy", "TP", 100]
    file = journal(Sheet1=[row, row], Sheet2=[row])
    assert (await load(client, account, "a.xlsx", file))["imported_count"] == 3
    assert (await load(client, account, "a.xlsx", file))["imported_count"] == 0


async def test_amounts_typed_as_text_in_excel(client):
    account = await book(client)
    day = datetime(2025, 6, 5)
    file = journal(
        June=[[day, None, "Buy", "SL", "-1,250.50"], [day, None, "Buy", "TP", "about 500"]]
    )
    done = await load(client, account, "a.xlsx", file)
    assert (done["preview"]["valid_rows"], done["preview"]["invalid_rows"]) == (1, 1)
    assert await net(client, account) == (1, -1250.5)


@pytest.mark.parametrize("amount", ["inf", "nan", "1e400", "1e17", "abc"])
async def test_an_impossible_amount_is_refused_and_the_book_still_opens(client, amount):
    account = await book(client)
    done = await load(
        client, account, "a.csv", HEAD + f"2025-06-05,,Buy,TP,{amount}\n2025-06-06,,Buy,TP,10\n"
    )
    assert done["imported_count"] == 1
    assert await net(client, account) == (1, 10)


@pytest.mark.parametrize(
    ("text", "number"),
    [
        ("-1 234.56", -1234.56),
        ("-1\u00a0234.56", -1234.56),
        ("(500.00)", -500),
        ("500-", -500),
        ("\u2212500", -500),
        ("1.234,56", 1234.56),
        ("1,234.56", 1234.56),
        ("1,00,000", 100000),
        ("12,5", 12.5),
        ("Rs. 1,250", 1250),
        ("₹-75", -75),
        ("", None),
        (None, None),
    ],
)
def test_numbers_as_people_write_them(text, number):
    assert ValueNormalizer.read_number(text) == number


@pytest.mark.parametrize("text", ["abc", "inf", "nan", "1,2,3", "12 lots", True, "--5"])
def test_unreadable_numbers_are_not_zero(text):
    with pytest.raises(ValueError):
        ValueNormalizer.read_number(text)


@pytest.mark.parametrize(
    ("text", "day_first", "expected"),
    [
        ("05/06/2025", True, "2025-06-05"),
        ("05.06.2025", True, "2025-06-05"),
        ("05/06/2025", False, "2025-05-06"),
        ("2025.06.05 14:30:15", True, "2025-06-05"),
        ("5 June 2025", True, "2025-06-05"),
        ("5/6/25", True, "2025-06-05"),
        ("Monday", True, None),
        ("12", True, None),
        ("June 2025", True, None),
        ("31/31/2025", True, None),
    ],
)
def test_dates(text, day_first, expected):
    found = ValueNormalizer.parse_datetime(text, "UTC", day_first)
    assert (found and found.date().isoformat()) == expected


def test_the_date_order_is_decided_once_for_a_file():
    assert ValueNormalizer.day_comes_first(["05/06/2025", "13/06/2025"]) == (True, None)
    assert ValueNormalizer.day_comes_first(["05/06/2025", "06/13/2025"]) == (False, None)
    assert ValueNormalizer.day_comes_first(["2025.06.05"]) == (True, None)
    assert ValueNormalizer.day_comes_first(["05/06/2025"])[1]


MT4 = """Ticket,Open Time,Type,Size,Item,Price,S / L,T / P,Close Time,Price,Commission,Taxes,Swap,Profit
1,2025.06.02 08:00:00,balance,,,,,,,,,,,5000.00
2,2025.06.03 09:00:00,buy,0.10,eurusd,1.10000,0,0,2025.06.03 10:00:00,1.10500,-1.00,0,0,50.00
3,2025.06.03 09:00:00,buy limit,0.10,eurusd,1.09000,0,0,2025.06.03 11:00:00,1.10500,0,0,0,
4,2025.06.04 09:00:00,sell,0.10,eurusd,1.10000,0,0,2025.06.04 10:00:00,1.10100,-1.00,0,0,(10.00)
5,2025.06.04 09:00:00,out,0.10,eurusd,1.10000,0,0,2025.06.04 10:00:00,1.10100,0,0,0,7
"""

MT5 = """Positions,,,,,,,,,,,,
Time,Position,Symbol,Type,Volume,Price,S / L,T / P,Time,Price,Commission,Swap,Profit
2025.06.03 09:00:00,11,EURUSD,buy,0.10,1.10000,,,2025.06.03 10:00:00,1.10500,-1.00,0.00,1 050.00
Orders,,,,,,,,,,,,
Open Time,Order,Symbol,Type,Volume,Price,S / L,T / P,Time,State,,Comment,
2025.06.03 09:00:00,12,EURUSD,buy,0.10 / 0.10,1.10000,,,2025.06.03 09:00:00,filled,,,
"""


def test_the_headings_metatrader_really_uses():
    four = MT4MT5Parser().parse(MT4.encode(), "a.csv")
    by_ticket = {c.ticket: c for c in four.candidates}
    assert set(by_ticket) == {"2", "4", "5"}
    first = by_ticket["2"]
    assert (first.open_price, first.close_price, first.net_pnl) == (1.1, 1.105, 49)
    assert by_ticket["4"].net_pnl == -11
    assert not by_ticket["5"].is_valid
    assert "2 rows left out" in four.warnings[0]

    five = MT4MT5Parser().parse(MT5.encode(), "a.csv").candidates
    assert [c.ticket for c in five] == ["11"]
    assert five[0].is_valid
    assert (five[0].duration_seconds, five[0].net_pnl) == (3600, 1049)


@pytest.mark.parametrize("cell", ["N200000", "ZZ20000"])
async def test_a_stray_cell_far_away_is_refused_quickly(client, cell):
    account = await book(client)
    workbook = Workbook()
    workbook.active.append(["DATE", "DAY", "OUTCOME", "RESULT", "P/L"])
    workbook.active.append([datetime(2025, 6, 5), None, "Buy", "TP", 100])
    workbook.active[cell] = "x"
    out = io.BytesIO()
    workbook.save(out)
    start = time.perf_counter()
    reply = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account},
        files={"file": ("a.xlsx", out.getvalue())},
    )
    assert time.perf_counter() - start < 5
    # A cell past the last column that is read does no harm. One below the last row might be a trade.
    assert reply.status_code == (400 if cell == "N200000" else 200)


async def test_undo_loses_to_a_commit_that_got_there_first(client, db_session, monkeypatch):
    account = await book(client)
    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account},
        files={"file": ("a.csv", (HEAD + "2025-06-05,,Buy,TP,100\n").encode())},
    )
    batch = preview.json()["data"]["batch_id"]
    execute, committed = db_session.execute, False

    async def commit_in_between(statement, *args, **kwargs):
        nonlocal committed
        if not committed and "UPDATE import_batches" in str(statement):
            committed = True
            await ImportService.commit_import(db=db_session, batch_id=batch, account_id=account)
        return await execute(statement, *args, **kwargs)

    monkeypatch.setattr(db_session, "execute", commit_in_between)
    with pytest.raises(DomainException, match="changed just now"):
        await ImportService.rollback_import_batch(db_session, batch, account)
    monkeypatch.undo()
    assert (await net(client, account))[0] == 1
    assert (
        await client.get(f"/api/v1/imports/{batch}", params={"account_id": account})
    ).status_code == 200


async def test_huge_money_in_a_book_is_refused(client):
    refused = await client.post(
        "/api/v1/accounts",
        content='{"name":"x","initial_balance":1e400}',
        headers={"Content-Type": "application/json"},
    )
    assert refused.status_code == 422
    account = await book(client)
    event = '{"event_type":"DEPOSIT","amount":1e400,"event_date":"2025-06-05T00:00:00Z"}'
    refused = await client.post(
        f"/api/v1/accounts/{account}/capital-events",
        content=event,
        headers={"Content-Type": "application/json"},
    )
    assert refused.status_code == 422
    assert (await client.get("/api/v1/accounts")).status_code == 200


async def test_times_carry_their_zone(client):
    account = await book(client)
    made = await client.post(
        f"/api/v1/accounts/{account}/capital-events",
        json={"event_type": "DEPOSIT", "amount": 5, "event_date": "2025-06-05T10:00:00+05:30"},
    )
    assert made.json()["data"]["event_date"] == "2025-06-05T04:30:00Z"
    await load(client, account, "a.csv", HEAD + "2025-06-18 01:30,,Buy,TP,100\n")
    point = (
        await client.get("/api/v1/analytics/equity-curve", params={"account_id": account})
    ).json()["data"][0]
    assert point["timestamp"] == "2025-06-17T20:00:00+00:00"
    found = await client.get(
        "/api/v1/trades", params={"account_id": account, "start_date": "2025-06-18T00:00:00+05:30"}
    )
    assert len(found.json()["data"]) == 1


async def test_reading_a_file_leaves_other_requests_running(client, monkeypatch):
    account = await book(client)
    ticks = 0

    def slow(*_):
        time.sleep(0.3)

    monkeypatch.setattr("app.services.import_service.ParserDetector.detect_parser", slow)

    async def tick():
        nonlocal ticks
        while True:
            await asyncio.sleep(0.01)
            ticks += 1

    task = asyncio.create_task(tick())
    await client.post(
        "/api/v1/imports/preview", data={"account_id": account}, files={"file": ("a.csv", b"x")}
    )
    task.cancel()
    assert ticks > 5
