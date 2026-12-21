"""P7: Operational Hygiene - upload pre-flight, import history metadata.

tzdata pinning is verified by the P4 suite (zoneinfo-based sessions).
"""
import pytest
from httpx import AsyncClient


async def _acc(client: AsyncClient, name: str) -> str:
    res = await client.post("/api/v1/accounts", json={"name": name, "currency": "USD"})
    assert res.status_code == 201
    return res.json()["data"]["id"]


def _csv() -> bytes:
    with open("tests/fixtures/sanitized_mt_trades.csv", "rb") as f:
        return f.read()


async def _import_and_commit(client: AsyncClient, account_id: str, content: bytes, name: str):
    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": (name, content, "text/csv")},
    )
    assert preview.status_code == 200
    batch_id = preview.json()["data"]["batch_id"]
    commit = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    assert commit.status_code == 200
    return batch_id


# ---------------------------------------------------------------------------
# 1. Upload pre-flight size guard
# ---------------------------------------------------------------------------


def _manual_multipart(account_id: str) -> bytes:
    """Well-formed multipart body so the request reaches the endpoint handler."""
    return (
        "--p7b\r\n"
        'Content-Disposition: form-data; name="account_id"\r\n\r\n' + account_id + "\r\n"
        "--p7b\r\n"
        'Content-Disposition: form-data; name="file"; filename="x.csv"\r\n'
        "Content-Type: text/csv\r\n\r\n"
        "Ticket,Profit\n1,10\n\r\n"
        "--p7b--\r\n"
    ).encode("utf-8")


@pytest.mark.asyncio
async def test_oversized_content_length_rejected_before_read(client: AsyncClient):
    """A declared Content-Length above the limit is rejected without buffering."""
    account_id = await _acc(client, "P7 Size Acc")
    res = await client.post(
        "/api/v1/imports/preview",
        content=_manual_multipart(account_id),
        headers={
            "Content-Type": "multipart/form-data; boundary=p7b",
            "Content-Length": str(16 * 1024 * 1024),  # 16MB declared > 15MB limit
        },
    )
    assert res.status_code == 400
    assert "Upload exceeds the maximum allowed size" in res.json()["error"]["message"]


@pytest.mark.asyncio
async def test_valid_content_length_passes_pre_flight(client: AsyncClient):
    account_id = await _acc(client, "P7 Valid Size Acc")
    content = _csv()
    res = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("trades.csv", content, "text/csv")},
    )
    # The declared length matches the real body and is far below the limit.
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_actual_size_enforcement_remains_authoritative(client: AsyncClient, monkeypatch):
    """A lying Content-Length cannot bypass the limit: the post-read check still
    rejects an oversized body (client-declared CL is only a fast path)."""
    from app.core.config import get_settings

    account_id = await _acc(client, "P7 Actual Size Acc")
    # Patch the cached settings instance; the router holds the same object.
    monkeypatch.setattr(get_settings(), "MAX_UPLOAD_SIZE_BYTES", 64)

    body = (
        "--p7b\r\n"
        'Content-Disposition: form-data; name="account_id"\r\n\r\n' + account_id + "\r\n"
        "--p7b\r\n"
        'Content-Disposition: form-data; name="file"; filename="big.csv"\r\n'
        "Content-Type: text/csv\r\n\r\n"
        + ("Ticket,Profit\n" + "1,10\n" * 40)  # well above the 64-byte limit
        + "\r\n--p7b--\r\n"
    ).encode("utf-8")

    res = await client.post(
        "/api/v1/imports/preview",
        content=body,
        headers={
            "Content-Type": "multipart/form-data; boundary=p7b",
            "Content-Length": "10",  # lie: pre-flight passes, body is ~500 bytes
        },
    )
    assert res.status_code == 400
    assert "bytes) exceeds" in res.json()["error"]["message"]  # post-read message


@pytest.mark.asyncio
async def test_non_numeric_content_length_falls_through(client: AsyncClient):
    """An unparseable Content-Length skips the pre-flight (isdigit gate) and the
    authoritative post-read check decides; the request must not break."""
    account_id = await _acc(client, "P7 No CL Acc")
    content = _csv()

    weird = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("trades.csv", content, "text/csv")},
        headers={"Content-Length": "not-a-number"},
    )
    assert weird.status_code == 200


# ---------------------------------------------------------------------------
# 2. Import history metadata (existing fields surfaced)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_import_batch_metadata_lifecycle(client: AsyncClient):
    account_id = await _acc(client, "P7 Metadata Acc")
    content = _csv()

    # PREVIEW state: created_at set, committed_at null, status PREVIEW
    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("meta.csv", content, "text/csv")},
    )
    batch_id = preview.json()["data"]["batch_id"]
    batch = preview.json()["data"]
    staged = (
        await client.get(f"/api/v1/imports/{batch_id}?account_id={account_id}")
    ).json()["data"]
    assert staged["status"] == "PREVIEW"
    assert staged["committed_at"] is None
    assert staged["created_at"]
    assert len(staged["file_hash"]) == 64

    # COMMITTED state: committed_at populated, counts accurate
    commit = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    committed = commit.json()["data"]
    assert committed["status"] == "COMMITTED"
    assert committed["committed_at"] is not None
    assert committed["imported_count"] == 135

    listed = (await client.get(f"/api/v1/imports?account_id={account_id}")).json()["data"]
    assert listed[0]["status"] == "COMMITTED"
    assert listed[0]["committed_at"] is not None
    assert listed[0]["valid_rows"] == 135
    assert listed[0]["duplicate_rows"] == 0

    # ROLLBACK removes the batch entirely (no ghost metadata)
    await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_id}")
    after = (await client.get(f"/api/v1/imports?account_id={account_id}")).json()["data"]
    assert after == []


@pytest.mark.asyncio
async def test_import_history_isolated_per_account(client: AsyncClient):
    acc_a = await _acc(client, "P7 Meta A")
    acc_b = await _acc(client, "P7 Meta B")

    await _import_and_commit(client, acc_a, _csv(), "a.csv")

    batches_b = (await client.get(f"/api/v1/imports?account_id={acc_b}")).json()["data"]
    assert batches_b == []


# ---------------------------------------------------------------------------
# 3. tzdata pin present (P4 semantics verified by the timezone suite)
# ---------------------------------------------------------------------------


def test_tzdata_package_resolvable():
    import importlib.util

    assert importlib.util.find_spec("tzdata") is not None
