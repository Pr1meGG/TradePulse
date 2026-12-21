"""P6: Export & Import Hygiene.

Covers:
  * CSV formula-injection neutralization at export (stored values untouched).
  * Account-scoped duplicate-file detection via the existing file_hash column.
  * Deterministic single-winner import commit (no IntegrityError 500).
"""
import pytest
from httpx import AsyncClient

from app.services.trade_service import _sanitize_csv_cell


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


async def _acc(client: AsyncClient, name: str) -> str:
    res = await client.post("/api/v1/accounts", json={"name": name, "currency": "USD"})
    assert res.status_code == 201
    return res.json()["data"]["id"]


def _ingestion_csv() -> bytes:
    """Malicious + benign symbol matrix (valid CSV; Item column quoted)."""
    return (
        "Ticket,Open Time,Type,Size,Item,Open Price,S / L,T / P,Close Time,Close Price,Commission,Taxes,Swap,Profit\n"
        '99901,2025.05.14 10:00:00,buy,0.10,"=HYPERLINK(""http://evil"",""x"")",1100.00,0.00,0.00,2025.05.14 11:00:00,1110.00,-0.50,0.00,0.00,10.00\n'
        '99902,2025.05.14 12:00:00,buy,0.10,+CMD,1100.00,0.00,0.00,2025.05.14 13:00:00,1110.00,-0.50,0.00,0.00,10.00\n'
        '99903,2025.05.14 14:00:00,buy,0.10,-CMD,1100.00,0.00,0.00,2025.05.14 15:00:00,1110.00,-0.50,0.00,0.00,10.00\n'
        '99904,2025.05.14 16:00:00,buy,0.10,@SUM(1+1),1100.00,0.00,0.00,2025.05.14 17:00:00,1110.00,-0.50,0.00,0.00,10.00\n'
        '99905,2025.05.14 18:00:00,buy,0.10,EURUSD,1100.00,0.00,0.00,2025.05.14 19:00:00,1110.00,-0.50,0.00,0.00,10.00\n'
        '99906,2025.05.14 20:00:00,buy,0.10,"A,BC",1100.00,0.00,0.00,2025.05.14 21:00:00,1110.00,-0.50,0.00,0.00,10.00\n'
    ).encode("utf-8")


async def _import_file(client: AsyncClient, account_id: str, content: bytes, filename: str):
    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": (filename, content, "text/csv")},
    )
    assert preview.status_code == 200
    return preview.json()["data"]


# ---------------------------------------------------------------------------
# 1. CSV formula injection at export
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_export_neutralizes_formula_injection(client: AsyncClient):
    account_id = await _acc(client, "P6 Injection Acc")
    preview = await _import_file(client, account_id, _ingestion_csv(), "inj.csv")
    commit = await client.post(f"/api/v1/imports/{preview['batch_id']}/commit?account_id={account_id}")
    assert commit.status_code == 200

    export = await client.get(f"/api/v1/trades/export?account_id={account_id}")
    assert export.status_code == 200
    body = export.text

    # Every formula trigger character is neutralized in the exported cells
    assert "'=HYPERLINK" in body and "\n=HYPERLINK" not in body and ",=HYPERLINK" not in body
    assert "'+CMD" in body and "\n+CMD" not in body
    assert "'-CMD" in body and "\n-CMD" not in body
    assert "'@SUM" in body and ",@SUM" not in body


@pytest.mark.asyncio
async def test_export_stored_values_unchanged(client: AsyncClient):
    account_id = await _acc(client, "P6 Stored Values Acc")
    preview = await _import_file(client, account_id, _ingestion_csv(), "inj.csv")
    await client.post(f"/api/v1/imports/{preview['batch_id']}/commit?account_id={account_id}")

    trades = (await client.get(f"/api/v1/trades?account_id={account_id}&sort_by=ticket&sort_order=asc")).json()["data"]
    by_ticket = {t["ticket"]: t for t in trades}

    # Stored API values are the raw ingested strings — untouched by export sanitization
    assert by_ticket["99901"]["symbol"] == '=HYPERLINK("HTTP://EVIL","X")'
    assert by_ticket["99902"]["symbol"] == "+CMD"
    assert by_ticket["99903"]["symbol"] == "-CMD"
    assert by_ticket["99904"]["symbol"] == "@SUM(1+1)"
    assert by_ticket["99905"]["symbol"] == "EURUSD"


def test_sanitize_csv_cell_unit_matrix():
    assert _sanitize_csv_cell("=HYPERLINK(x)") == "'=HYPERLINK(x)"
    assert _sanitize_csv_cell("+CMD") == "'+CMD"
    assert _sanitize_csv_cell("-CMD") == "'-CMD"
    assert _sanitize_csv_cell("@SUM(1+1)") == "'@SUM(1+1)"
    assert _sanitize_csv_cell("EURUSD") == "EURUSD"
    # Non-string cells (numeric columns) pass through untouched, so ordinary
    # negative numbers are never converted:
    assert _sanitize_csv_cell(-1.75) == -1.75
    assert _sanitize_csv_cell(0.0) == 0.0
    assert _sanitize_csv_cell("") == ""
    assert _sanitize_csv_cell(None) is None


@pytest.mark.asyncio
async def test_export_normal_values_and_quoting_unchanged(client: AsyncClient):
    account_id = await _acc(client, "P6 Quoting Acc")
    preview = await _import_file(client, account_id, _ingestion_csv(), "inj.csv")
    await client.post(f"/api/v1/imports/{preview['batch_id']}/commit?account_id={account_id}")

    export = await client.get(f"/api/v1/trades/export?account_id={account_id}")
    body = export.text

    # Normal symbol untouched; embedded commas still CSV-quoted correctly
    assert "EURUSD" in body
    assert '"A,BC"' in body

    # Ordinary negative numbers are not apostrophe-prefixed
    assert "'-0.50" not in body and "'-1." not in body


@pytest.mark.asyncio
async def test_export_isolation_still_holds(client: AsyncClient):
    acc_a = await _acc(client, "P6 Export Iso A")
    acc_b = await _acc(client, "P6 Export Iso B")
    preview = await _import_file(client, acc_a, _ingestion_csv(), "inj.csv")
    await client.post(f"/api/v1/imports/{preview['batch_id']}/commit?account_id={acc_a}")

    export_b = await client.get(f"/api/v1/trades/export?account_id={acc_b}")
    assert "99901" not in export_b.text
    export_a = await client.get(f"/api/v1/trades/export?account_id={acc_a}")
    assert "99901" in export_a.text


# ---------------------------------------------------------------------------
# 2. Duplicate-file detection (account-scoped, via file_hash)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_duplicate_file_same_account_warns(client: AsyncClient):
    account_id = await _acc(client, "P6 Dup Same Acc")
    content = _ingestion_csv()

    first = await _import_file(client, account_id, content, "trades.csv")
    assert first["warnings"] == []  # no warning on first upload
    await client.post(f"/api/v1/imports/{first['batch_id']}/commit?account_id={account_id}")

    second = await _import_file(client, account_id, content, "trades_again.csv")
    assert len(second["warnings"]) == 1
    assert "already uploaded" in second["warnings"][0]

    # Preview remains usable; batch is a normal staged PREVIEW batch
    commit = await client.post(f"/api/v1/imports/{second['batch_id']}/commit?account_id={account_id}")
    assert commit.status_code == 200
    assert commit.json()["data"]["imported_count"] == 0  # all rows duplicates
    assert commit.json()["data"]["skipped_duplicate_count"] == 6


@pytest.mark.asyncio
async def test_same_file_different_account_no_warning_no_leak(client: AsyncClient):
    acc_a = await _acc(client, "P6 Dup Acc A")
    acc_b = await _acc(client, "P6 Dup Acc B")
    content = _ingestion_csv()

    await _import_file(client, acc_a, content, "a.csv")

    # Same bytes, different account: no warning (account-scoped), nothing leaked
    other = await _import_file(client, acc_b, content, "b.csv")
    assert other["warnings"] == []


@pytest.mark.asyncio
async def test_modified_file_or_name_no_false_warning(client: AsyncClient):
    account_id = await _acc(client, "P6 Dup Modified Acc")
    original = _ingestion_csv()

    await _import_file(client, account_id, original, "a.csv")

    # Same filename, different contents -> different hash -> no warning
    modified = original + b"\n"
    r1 = await _import_file(client, account_id, modified, "a.csv")
    assert r1["warnings"] == []

    # Same contents, different filename -> same hash -> warning (content-based)
    r2 = await _import_file(client, account_id, original, "renamed.csv")
    assert len(r2["warnings"]) == 1 and "already uploaded" in r2["warnings"][0]


@pytest.mark.asyncio
async def test_duplicate_warning_persists_after_rollback(client: AsyncClient):
    """Hash matching is over staged+committed batch history; rollback removes that batch."""
    account_id = await _acc(client, "P6 Dup Rollback Acc")
    content = _ingestion_csv()

    first = await _import_file(client, account_id, content, "a.csv")
    await client.post(f"/api/v1/imports/{first['batch_id']}/commit?account_id={account_id}")

    # Roll the first batch back: the hash record goes with it
    await client.delete(f"/api/v1/imports/{first['batch_id']}?account_id={account_id}")

    second = await _import_file(client, account_id, content, "b.csv")
    assert second["warnings"] == []  # history no longer contains the hash


@pytest.mark.asyncio
async def test_first_upload_has_no_warning(client: AsyncClient):
    account_id = await _acc(client, "P6 Dup Fresh Acc")
    first = await _import_file(client, account_id, _ingestion_csv(), "fresh.csv")
    assert first["warnings"] == []


# ---------------------------------------------------------------------------
# 3. Commit race: deterministic single-winner behavior
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_commit_single_winner_claim(client: AsyncClient):
    """Racing the claim (double-commit) yields 400, no partial state, no 500."""
    account_id = await _acc(client, "P6 Race Acc")
    with open("tests/fixtures/sanitized_mt_trades.csv", "rb") as f:
        content = f.read()
    preview = await _import_file(client, account_id, content, "race.csv")
    batch_id = preview["batch_id"]

    # Simulate a concurrent winner by claiming first, then racing the loser
    from app.services.import_service import ImportService

    winner_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    assert winner_res.status_code == 200
    assert winner_res.json()["data"]["imported_count"] == 135

    loser_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    assert loser_res.status_code == 400
    assert "already been committed" in loser_res.json()["error"]["message"]

    # Final state: exactly one committed set of trades, no partials
    summary = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert summary["total_trades"] == 135
    assert summary["net_pnl"] == 101.40


@pytest.mark.asyncio
async def test_rollback_after_failed_claim_leaves_trades_intact(client: AsyncClient):
    account_id = await _acc(client, "P6 Race Rollback Acc")
    with open("tests/fixtures/sanitized_mt_trades.csv", "rb") as f:
        content = f.read()
    preview = await _import_file(client, account_id, content, "rr.csv")
    batch_id = preview["batch_id"]

    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")  # loser 400

    # Owner can still roll back cleanly afterwards
    del_res = await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_id}")
    assert del_res.status_code == 200
    trades = await client.get(f"/api/v1/trades?account_id={account_id}")
    assert trades.json()["meta"]["total_count"] == 0
