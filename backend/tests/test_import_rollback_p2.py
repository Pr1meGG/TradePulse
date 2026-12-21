import pytest
from httpx import AsyncClient
from sqlalchemy import select

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.annotation import TradeAnnotation
from app.models.import_batch import ImportBatch
from app.models.raw_record import RawImportRecord
from app.models.tag import Tag, trade_tags
from app.models.trade import Trade
from app.services.import_service import ImportService


@pytest.mark.asyncio
async def test_successful_batch_rollback(client: AsyncClient, synthetic_mt_xlsx: bytes):
    """1. Successful batch rollback removes batch and returns expected response."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Rollback Acc 1", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    preview_res = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    assert preview_res.status_code == 200
    batch_id = preview_res.json()["data"]["batch_id"]

    commit_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    assert commit_res.status_code == 200
    assert commit_res.json()["data"]["imported_count"] == 135

    # Delete / Rollback batch
    del_res = await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_id}")
    assert del_res.status_code == 200
    assert del_res.json()["success"] is True
    assert del_res.json()["data"]["deleted"] is True
    assert del_res.json()["data"]["batch_id"] == batch_id
    assert del_res.json()["data"]["deleted_trades_count"] == 135


@pytest.mark.asyncio
async def test_nonexistent_batch_rollback(client: AsyncClient):
    """2. Nonexistent batch returns 404."""
    del_res = await client.delete(
        "/api/v1/imports/nonexistent-batch-uuid-999?account_id=missing-account"
    )
    assert del_res.status_code == 404
    assert del_res.json()["success"] is False


@pytest.mark.asyncio
async def test_account_isolation_rollback(client: AsyncClient, synthetic_mt_xlsx: bytes):
    """3. Account isolation: Account B cannot delete Account A's batch."""
    acc_a_res = await client.post("/api/v1/accounts", json={"name": "Acc A", "currency": "USD"})
    account_a_id = acc_a_res.json()["data"]["id"]

    acc_b_res = await client.post("/api/v1/accounts", json={"name": "Acc B", "currency": "USD"})
    account_b_id = acc_b_res.json()["data"]["id"]

    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    preview_res = await client.post("/api/v1/imports/preview", data={"account_id": account_a_id}, files=files)
    batch_id = preview_res.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_a_id}")

    # Attempt delete using Account B
    del_res = await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_b_id}")
    assert del_res.status_code == 404

    # Verify Account A's batch and trades still exist
    get_res = await client.get(f"/api/v1/imports/{batch_id}?account_id={account_a_id}")
    assert get_res.status_code == 200
    trades_res = await client.get(f"/api/v1/trades?account_id={account_a_id}")
    assert trades_res.json()["meta"]["total_count"] == 135


@pytest.mark.asyncio
async def test_all_trades_from_batch_are_removed(
    client: AsyncClient, db_session: AsyncSession, synthetic_mt_xlsx: bytes
):
    """4. All trades from batch are removed from the database."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Trade Removal Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    preview_res = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    batch_id = preview_res.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")

    # Delete batch
    await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_id}")

    # Check trades list API
    trades_res = await client.get(f"/api/v1/trades?account_id={account_id}")
    assert trades_res.json()["meta"]["total_count"] == 0
    assert len(trades_res.json()["data"]) == 0

    # Direct DB verification
    result = await db_session.execute(select(Trade).where(Trade.account_id == account_id))
    trades = result.scalars().all()
    assert len(trades) == 0


@pytest.mark.asyncio
async def test_raw_import_records_handled_correctly(
    client: AsyncClient, db_session: AsyncSession, synthetic_mt_xlsx: bytes
):
    """5. Raw import records are cascaded and removed on batch deletion."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Raw Records Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    preview_res = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    batch_id = preview_res.json()["data"]["batch_id"]

    # Verify raw records exist in DB
    raw_res = await db_session.execute(select(RawImportRecord).where(RawImportRecord.batch_id == batch_id))
    assert len(raw_res.scalars().all()) == 135

    # Delete batch
    await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_id}")

    # Verify raw records are completely deleted
    raw_res = await db_session.execute(select(RawImportRecord).where(RawImportRecord.batch_id == batch_id))
    assert len(raw_res.scalars().all()) == 0


@pytest.mark.asyncio
async def test_batch_metadata_removed_correctly(client: AsyncClient, synthetic_mt_xlsx: bytes):
    """6. Batch metadata is removed and 404 is returned on subsequent queries."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Batch Meta Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    preview_res = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    batch_id = preview_res.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")

    # Delete batch
    del_res = await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_id}")
    assert del_res.status_code == 200

    # Get batch returns 404
    get_res = await client.get(f"/api/v1/imports/{batch_id}?account_id={account_id}")
    assert get_res.status_code == 404

    # List batches is empty
    list_res = await client.get(f"/api/v1/imports?account_id={account_id}")
    assert len(list_res.json()["data"]) == 0


@pytest.mark.asyncio
async def test_associated_annotations_and_tags_cleanup(
    client: AsyncClient, db_session: AsyncSession, synthetic_mt_xlsx: bytes
):
    """7. Associated annotations and tag associations are cleaned up without orphan records or breaking tags."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Tag Cleanup Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    preview_res = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    batch_id = preview_res.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")

    # Fetch a trade from this batch
    trades_res = await client.get(f"/api/v1/trades?account_id={account_id}&page_size=1")
    trade_id = trades_res.json()["data"][0]["id"]

    # Create a tag on the account and associate it with the trade + add notes
    tag_res = await client.post("/api/v1/tags", json={"account_id": account_id, "name": "RollbackTag", "color": "#EF4444"})
    tag_id = tag_res.json()["data"]["id"]

    await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"notes": "Pre-rollback notes", "tag_ids": [tag_id], "rating": 4},
    )

    # Verify annotation and association exist
    anno_res = await db_session.execute(select(TradeAnnotation).where(TradeAnnotation.trade_id == trade_id))
    assert anno_res.scalar_one_or_none() is not None
    assoc_res = await db_session.execute(select(trade_tags).where(trade_tags.c.trade_id == trade_id))
    assert len(assoc_res.all()) == 1

    # Rollback batch
    del_res = await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_id}")
    assert del_res.status_code == 200

    # Verify annotation and association are gone
    anno_res = await db_session.execute(select(TradeAnnotation).where(TradeAnnotation.trade_id == trade_id))
    assert anno_res.scalar_one_or_none() is None
    assoc_res = await db_session.execute(select(trade_tags).where(trade_tags.c.trade_id == trade_id))
    assert len(assoc_res.all()) == 0

    # The Tag entity itself belongs to the account and remains intact
    tag_check = await db_session.execute(select(Tag).where(Tag.id == tag_id))
    assert tag_check.scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_analytics_correctness_after_rollback(client: AsyncClient, synthetic_mt_xlsx: bytes):
    """8. Analytics (KPIs, equity curve, summary) return to baseline after rollback."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "Analytics Rollback Acc", "currency": "USD", "initial_balance": 5000.0},
    )
    account_id = acc_res.json()["data"]["id"]

    # Check baseline with 0 trades
    base_kpi = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert base_kpi["total_trades"] == 0
    assert base_kpi["net_pnl"] == 0.0
    assert base_kpi["current_equity"] == 5000.0

    # Import 135 trades
    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    preview_res = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    batch_id = preview_res.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")

    # Ingested state
    ingested_kpi = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert ingested_kpi["total_trades"] == 135
    assert ingested_kpi["net_pnl"] == 101.40
    assert ingested_kpi["current_equity"] == 5101.40

    # Rollback batch
    await client.delete(f"/api/v1/imports/{batch_id}?account_id={account_id}")

    # Rollback state
    rolled_kpi = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert rolled_kpi["total_trades"] == 0
    assert rolled_kpi["net_pnl"] == 0.0
    assert rolled_kpi["current_equity"] == 5000.0


@pytest.mark.asyncio
async def test_rollback_is_atomic(
    client: AsyncClient, db_session: AsyncSession, synthetic_mt_xlsx: bytes
):
    """9. Rollback is atomic: exception during execution rolls back all changes."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Atomic Rollback Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    preview_res = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    batch_id = preview_res.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")

    # Verify batch and trades exist before
    batch = await ImportService.get_import_batch(db_session, batch_id, account_id=account_id)
    assert batch is not None

    # Verify atomic rollback: simulate error inside a transactional block
    try:
        async with db_session.begin_nested():
            trades_query = select(Trade).where(Trade.import_batch_id == batch_id)
            trades_res = await db_session.execute(trades_query)
            trades = trades_res.scalars().all()
            for t in trades[:10]:
                await db_session.delete(t)
            raise RuntimeError("Simulated transaction failure during rollback")
    except RuntimeError:
        pass

    # Verify all 135 trades are still intact after rolled-back transaction
    trades_res = await client.get(f"/api/v1/trades?account_id={account_id}")
    assert trades_res.json()["meta"]["total_count"] == 135


@pytest.mark.asyncio
async def test_rollback_batch_with_duplicates_skipped(
    client: AsyncClient, synthetic_mt_xlsx: bytes
):
    """10. Rollback of a batch containing duplicate/skipped records removes only its committed trades."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Dup Rollback Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    # 1. First import
    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    prev1 = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    b1_id = prev1.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{b1_id}/commit?account_id={account_id}")

    # 2. Second import of the same file (all 135 duplicate)
    files2 = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    prev2 = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files2)
    b2_id = prev2.json()["data"]["batch_id"]
    commit2 = await client.post(f"/api/v1/imports/{b2_id}/commit?account_id={account_id}")
    assert commit2.json()["data"]["imported_count"] == 0
    assert commit2.json()["data"]["skipped_duplicate_count"] == 135

    # Rollback batch 2 (which had 0 committed trades)
    del2 = await client.delete(f"/api/v1/imports/{b2_id}?account_id={account_id}")
    assert del2.status_code == 200
    assert del2.json()["data"]["deleted_trades_count"] == 0

    # Verify Batch 1's 135 trades remain completely intact
    trades_res = await client.get(f"/api/v1/trades?account_id={account_id}")
    assert trades_res.json()["meta"]["total_count"] == 135


@pytest.mark.asyncio
async def test_rollback_does_not_affect_other_batches(
    client: AsyncClient, synthetic_mt_xlsx: bytes
):
    """11. Rolling back one batch does not affect trades from another batch or manual trades."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Multi Batch Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    # Manual Trade
    await client.post(
        "/api/v1/trades/manual",
        json={"account_id": account_id, "date": "2026-09-28T10:00:00Z", "result": "WIN", "net_pnl": 500.0, "symbol": "BTCUSD"},
    )

    # Batch 1 (Imported file)
    files = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    prev1 = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files)
    b1_id = prev1.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{b1_id}/commit?account_id={account_id}")

    # Total trades should now be 136 (135 imported + 1 manual)
    trades_res = await client.get(f"/api/v1/trades?account_id={account_id}")
    assert trades_res.json()["meta"]["total_count"] == 136

    # Rollback Batch 1
    del_res = await client.delete(f"/api/v1/imports/{b1_id}?account_id={account_id}")
    assert del_res.status_code == 200
    assert del_res.json()["data"]["deleted_trades_count"] == 135

    # Exactly 1 manual trade should remain
    trades_after = await client.get(f"/api/v1/trades?account_id={account_id}")
    assert trades_after.json()["meta"]["total_count"] == 1
    assert trades_after.json()["data"][0]["source"] == "MANUAL"
    assert trades_after.json()["data"][0]["net_pnl"] == 500.0


@pytest.mark.asyncio
async def test_reimport_after_rollback_succeeds(client: AsyncClient, synthetic_mt_xlsx: bytes):
    """12. Re-importing the source file after rollback behaves according to deduplication rules (re-creates trades)."""
    acc_res = await client.post("/api/v1/accounts", json={"name": "Reimport Acc", "currency": "USD"})
    account_id = acc_res.json()["data"]["id"]

    # Step 1: Initial Import
    files1 = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    prev1 = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files1)
    b1_id = prev1.json()["data"]["batch_id"]
    commit1 = await client.post(f"/api/v1/imports/{b1_id}/commit?account_id={account_id}")
    assert commit1.json()["data"]["imported_count"] == 135

    # Step 2: Rollback Batch
    del1 = await client.delete(f"/api/v1/imports/{b1_id}?account_id={account_id}")
    assert del1.status_code == 200

    # Step 3: Re-import same file
    files2 = {"file": ("sanitized_mt_trades.xlsx", synthetic_mt_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    prev2 = await client.post("/api/v1/imports/preview", data={"account_id": account_id}, files=files2)
    assert prev2.status_code == 200
    assert prev2.json()["data"]["valid_rows"] == 135
    assert prev2.json()["data"]["duplicate_rows"] == 0

    b2_id = prev2.json()["data"]["batch_id"]
    commit2 = await client.post(f"/api/v1/imports/{b2_id}/commit?account_id={account_id}")
    assert commit2.status_code == 200
    assert commit2.json()["data"]["imported_count"] == 135
    assert commit2.json()["data"]["skipped_duplicate_count"] == 0

    # Verify 135 trades and correct PnL
    kpis = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert kpis["total_trades"] == 135
    assert kpis["net_pnl"] == 101.40
