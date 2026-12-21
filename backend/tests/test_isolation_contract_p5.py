"""P5: Enforced Account Isolation & Mutation Contract Hardening.

Contract under test:
  * Every account-scoped mutation REQUIRES account_id (omitted -> 422).
  * A resource belonging to another account yields 404 (never 403/200),
    so resource existence is not leaked across accounts.
  * Import commit verifies batch ownership before mutating.
  * PATCH semantics are explicit: absent field = no change, explicit
    empty/null = clear (NULL) - persisted, not just status codes.
"""
import pytest
from httpx import AsyncClient


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


async def _create_account(client: AsyncClient, name: str) -> str:
    res = await client.post("/api/v1/accounts", json={"name": name, "currency": "USD"})
    assert res.status_code == 201
    return res.json()["data"]["id"]


async def _create_manual_trade(
    client: AsyncClient, account_id: str, pnl: float = 100.0, logic: str | None = None
) -> str:
    payload = {
        "account_id": account_id,
        "date": "2026-09-28T10:00:00Z",
        "result": "WIN",
        "net_pnl": pnl,
    }
    if logic is not None:
        payload["logic"] = logic
    res = await client.post("/api/v1/trades/manual", json=payload)
    assert res.status_code == 201
    return res.json()["data"]["id"]


async def _create_tag(client: AsyncClient, account_id: str, name: str) -> str:
    res = await client.post(
        "/api/v1/tags", json={"account_id": account_id, "name": name, "color": "#3B82F6"}
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


async def _create_capital_event(client: AsyncClient, account_id: str, amount: float) -> str:
    res = await client.post(
        f"/api/v1/accounts/{account_id}/capital-events",
        json={"event_type": "DEPOSIT", "amount": amount, "event_date": "2026-09-27T12:00:00Z"},
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


async def _stage_import(client: AsyncClient, account_id: str) -> str:
    with open("tests/fixtures/sanitized_mt_trades.csv", "rb") as f:
        file_bytes = f.read()
    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("sanitized_mt_trades.csv", file_bytes, "text/csv")},
    )
    assert preview.status_code == 200
    return preview.json()["data"]["batch_id"]


# ---------------------------------------------------------------------------
# 1. Parametrized matrix: omitted account_id -> 422 on every scoped mutation
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "resource_kind,method,build_path",
    [
        ("trade", "PATCH", lambda rid: f"/api/v1/trades/{rid}"),
        ("trade", "DELETE", lambda rid: f"/api/v1/trades/{rid}"),
        ("trade", "PATCH", lambda rid: f"/api/v1/trades/{rid}/annotations"),
        ("tag", "PATCH", lambda rid: f"/api/v1/tags/{rid}"),
        ("tag", "DELETE", lambda rid: f"/api/v1/tags/{rid}"),
        ("capital_event", "DELETE", lambda rid: f"/api/v1/capital-events/{rid}"),
    ],
)
async def test_omitted_account_id_rejected_422(client, resource_kind, method, build_path):
    account_id = await _create_account(client, f"Omit {resource_kind} {method}")
    if resource_kind == "trade":
        resource_id = await _create_manual_trade(client, account_id)
    elif resource_kind == "tag":
        resource_id = await _create_tag(client, account_id, "Omitted Tag")
    else:
        resource_id = await _create_capital_event(client, account_id, 500.0)

    response = await client.request(method, build_path(resource_id), json={"net_pnl": 1.0})
    assert response.status_code == 422
    assert response.json()["success"] is False


@pytest.mark.asyncio
async def test_omitted_account_id_rejected_on_import_commit_and_rollback(client):
    account_id = await _create_account(client, "Omit Import Acc")
    batch_id = await _stage_import(client, account_id)

    commit_no_acc = await client.post(f"/api/v1/imports/{batch_id}/commit")
    assert commit_no_acc.status_code == 422

    rollback_no_acc = await client.delete(f"/api/v1/imports/{batch_id}")
    assert rollback_no_acc.status_code == 422

    # Batch must remain staged and intact
    get_res = await client.get(f"/api/v1/imports/{batch_id}?account_id={account_id}")
    assert get_res.status_code == 200
    assert get_res.json()["data"]["status"] == "PREVIEW"


# ---------------------------------------------------------------------------
# 2. Wrong account -> 404 for every scoped mutation
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_trade_patch_wrong_account_404(client):
    acc_a = await _create_account(client, "WPatch A")
    acc_b = await _create_account(client, "WPatch B")
    trade_id = await _create_manual_trade(client, acc_a)

    res = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={acc_b}", json={"net_pnl": 999.0}
    )
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"

    # Value unchanged in Account A
    get_res = await client.get(f"/api/v1/trades/{trade_id}?account_id={acc_a}")
    assert get_res.json()["data"]["net_pnl"] == 100.0


@pytest.mark.asyncio
async def test_trade_patch_malformed_account_ids(client):
    """P5.5: garbage, empty, and zero-UUID account values all behave as unknown-account 404."""
    acc_a = await _create_account(client, "Malformed Acc")
    trade_id = await _create_manual_trade(client, acc_a)

    for bad in ("definitely-not-a-uuid", "", "00000000-0000-0000-0000-000000000000"):
        res = await client.patch(
            f"/api/v1/trades/{trade_id}",
            params={"account_id": bad},
            json={"net_pnl": 42.0},
        )
        assert res.status_code == 404, f"account_id={bad!r} -> {res.status_code}"

    ok = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={acc_a}", json={"net_pnl": 43.0}
    )
    assert ok.status_code == 200
    assert ok.json()["data"]["net_pnl"] == 43.0


@pytest.mark.asyncio
async def test_trade_delete_wrong_account_404(client):
    acc_a = await _create_account(client, "WDel A")
    acc_b = await _create_account(client, "WDel B")
    trade_id = await _create_manual_trade(client, acc_a)

    res = await client.delete(f"/api/v1/trades/{trade_id}?account_id={acc_b}")
    assert res.status_code == 404

    get_res = await client.get(f"/api/v1/trades/{trade_id}?account_id={acc_a}")
    assert get_res.status_code == 200


@pytest.mark.asyncio
async def test_annotation_patch_wrong_account_404(client):
    acc_a = await _create_account(client, "WAnno A")
    acc_b = await _create_account(client, "WAnno B")
    trade_id = await _create_manual_trade(client, acc_a, logic="Secret notes")

    res = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={acc_b}",
        json={"notes": "hijacked"},
    )
    assert res.status_code == 404

    get_res = await client.get(f"/api/v1/trades/{trade_id}?account_id={acc_a}")
    assert get_res.json()["data"]["annotation"]["notes"] == "Secret notes"


@pytest.mark.asyncio
async def test_tag_patch_and_delete_wrong_account_404(client):
    acc_a = await _create_account(client, "WTag A")
    acc_b = await _create_account(client, "WTag B")
    tag_id = await _create_tag(client, acc_a, "Protected Tag")

    patch_res = await client.patch(
        f"/api/v1/tags/{tag_id}?account_id={acc_b}", json={"name": "Hijacked"}
    )
    assert patch_res.status_code == 404

    del_res = await client.delete(f"/api/v1/tags/{tag_id}?account_id={acc_b}")
    assert del_res.status_code == 404

    tags_a = (await client.get(f"/api/v1/tags?account_id={acc_a}")).json()["data"]
    assert [t["name"] for t in tags_a] == ["Protected Tag"]


@pytest.mark.asyncio
async def test_capital_event_delete_wrong_account_404(client):
    acc_a = await _create_account(client, "WCap A")
    acc_b = await _create_account(client, "WCap B")
    event_id = await _create_capital_event(client, acc_a, 750.0)

    res = await client.delete(f"/api/v1/capital-events/{event_id}?account_id={acc_b}")
    assert res.status_code == 404

    events_a = (await client.get(f"/api/v1/accounts/{acc_a}/capital-events")).json()["data"]
    assert len(events_a) == 1


@pytest.mark.asyncio
async def test_import_commit_wrong_account_404_and_recoverable(client):
    acc_a = await _create_account(client, "WCommit A")
    acc_b = await _create_account(client, "WCommit B")
    batch_id = await _stage_import(client, acc_a)

    res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={acc_b}")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"

    # Batch was NOT committed by the wrong account
    get_res = await client.get(f"/api/v1/imports/{batch_id}?account_id={acc_a}")
    assert get_res.json()["data"]["status"] == "PREVIEW"

    # Owner can still commit normally afterwards
    ok_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={acc_a}")
    assert ok_res.status_code == 200
    assert ok_res.json()["data"]["imported_count"] == 135


@pytest.mark.asyncio
async def test_import_rollback_wrong_account_404(client):
    acc_a = await _create_account(client, "WRollback A")
    acc_b = await _create_account(client, "WRollback B")
    batch_id = await _stage_import(client, acc_a)
    commit_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={acc_a}")
    assert commit_res.status_code == 200

    res = await client.delete(f"/api/v1/imports/{batch_id}?account_id={acc_b}")
    assert res.status_code == 404

    trades_res = await client.get(f"/api/v1/trades?account_id={acc_a}")
    assert trades_res.json()["meta"]["total_count"] == 135


@pytest.mark.asyncio
async def test_get_import_batch_is_account_scoped(client):
    """P5.5 regression: batch detail is required-scoped (omitted 422 / cross-account 404)."""
    acc_a = await _create_account(client, "GetBatch A")
    acc_b = await _create_account(client, "GetBatch B")
    batch_id = await _stage_import(client, acc_a)
    commit_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={acc_a}")
    assert commit_res.status_code == 200

    omitted = await client.get(f"/api/v1/imports/{batch_id}")
    assert omitted.status_code == 422

    wrong = await client.get(f"/api/v1/imports/{batch_id}?account_id={acc_b}")
    assert wrong.status_code == 404

    ok = await client.get(f"/api/v1/imports/{batch_id}?account_id={acc_a}")
    assert ok.status_code == 200
    assert ok.json()["data"]["account_id"] == acc_a


# ---------------------------------------------------------------------------
# 3. Correct account still succeeds (positive controls)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_correct_account_mutations_succeed(client):
    account_id = await _create_account(client, "Positive Controls")
    trade_id = await _create_manual_trade(client, account_id)
    tag_id = await _create_tag(client, account_id, "Control Tag")
    event_id = await _create_capital_event(client, account_id, 300.0)

    patch_trade = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={account_id}", json={"net_pnl": 123.0}
    )
    assert patch_trade.status_code == 200
    assert patch_trade.json()["data"]["net_pnl"] == 123.0

    patch_anno = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"notes": "control", "rating": 3, "tag_ids": [tag_id]},
    )
    assert patch_anno.status_code == 200

    del_tag = await client.delete(f"/api/v1/tags/{tag_id}?account_id={account_id}")
    assert del_tag.status_code == 200

    del_event = await client.delete(f"/api/v1/capital-events/{event_id}?account_id={account_id}")
    assert del_event.status_code == 200

    del_trade = await client.delete(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    assert del_trade.status_code == 200


# ---------------------------------------------------------------------------
# 4. Annotation clear semantics (explicit PATCH, persisted)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_annotation_clear_persists_null(client):
    account_id = await _create_account(client, "Anno Clear Acc")
    trade_id = await _create_manual_trade(
        client, account_id, logic="Original reasoning", pnl=80.0
    )

    # Initial state from creation
    trade = (
        await client.get(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    ).json()["data"]
    assert trade["annotation"]["notes"] == "Original reasoning"

    # Empty string clears notes, keeps rating untouched (absent = no change)
    clear_notes = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"notes": ""},
    )
    assert clear_notes.status_code == 200
    assert clear_notes.json()["data"]["annotation"]["notes"] is None

    # Set rating + mistake
    await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"rating": 4, "mistake_category": "FOMO_CHASING"},
    )

    # Explicit null clears rating while mistake_category survives
    clear_rating = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"rating": None},
    )
    assert clear_rating.status_code == 200
    anno = clear_rating.json()["data"]["annotation"]
    assert anno["rating"] is None
    assert anno["mistake_category"] == "FOMO_CHASING"
    assert anno["notes"] is None  # stayed cleared

    # Empty string clears mistake_category
    clear_mistake = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"mistake_category": ""},
    )
    anno = clear_mistake.json()["data"]["annotation"]
    assert anno["mistake_category"] is None

    # Persistence: fresh fetch from the API reflects all clears
    refetch = (
        await client.get(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    ).json()["data"]
    assert refetch["annotation"]["notes"] is None
    assert refetch["annotation"]["rating"] is None
    assert refetch["annotation"]["mistake_category"] is None

    # Whitespace-only counts as explicit clear too
    await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"notes": "   "},
    )
    refetch2 = (
        await client.get(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    ).json()["data"]
    assert refetch2["annotation"]["notes"] is None


@pytest.mark.asyncio
async def test_annotation_empty_payload_changes_nothing(client):
    account_id = await _create_account(client, "Anno Noop Acc")
    trade_id = await _create_manual_trade(client, account_id, logic="Keep me")

    res = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}", json={}
    )
    assert res.status_code == 200
    assert res.json()["data"]["annotation"]["notes"] == "Keep me"


@pytest.mark.asyncio
async def test_annotation_clear_on_trade_without_annotation(client):
    """Clearing on a trade with no annotation must not fabricate an empty row."""
    account_id = await _create_account(client, "Anno Bare Acc")
    trade_id = await _create_manual_trade(client, account_id, logic=None)

    res = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"notes": ""},
    )
    assert res.status_code == 200
    assert res.json()["data"]["annotation"] is None

    # An int field must reject non-int payloads outright (422), never store junk.
    bad_rating = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"rating": ""},
    )
    assert bad_rating.status_code == 422


@pytest.mark.asyncio
async def test_annotation_explicit_null_clears_persisted_value(client):
    """P5.5 regression: explicit null must clear fields without a 500 (None.strip crash)."""
    account_id = await _create_account(client, "Anno Null Acc")
    trade_id = await _create_manual_trade(client, account_id, logic="base note")
    url = f"/api/v1/trades/{trade_id}/annotations"

    await client.patch(
        f"{url}?account_id={account_id}",
        json={"rating": 2, "mistake_category": "REVENGE_TRADE"},
    )
    res = await client.patch(
        f"{url}?account_id={account_id}",
        json={"rating": None, "mistake_category": None, "notes": None},
    )
    assert res.status_code == 200
    anno = res.json()["data"]["annotation"]
    assert anno["rating"] is None
    assert anno["mistake_category"] is None
    assert anno["notes"] is None

    # Persistence check via fresh fetch
    refetched = (
        await client.get(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    ).json()["data"]
    assert refetched["annotation"]["notes"] is None
    assert refetched["annotation"]["rating"] is None
    assert refetched["annotation"]["mistake_category"] is None

    # Value can be re-set after clearing (row still exists)
    re_set = await client.patch(
        f"{url}?account_id={account_id}", json={"notes": "round two"}
    )
    assert re_set.json()["data"]["annotation"]["notes"] == "round two"


# ---------------------------------------------------------------------------
# 5. Tag create unknown account / distribution unknown account
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_tag_create_unknown_account_404(client):
    res = await client.post(
        "/api/v1/tags",
        json={"account_id": "nonexistent-account-id", "name": "Ghost Tag"},
    )
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"


@pytest.mark.asyncio
async def test_analytics_distribution_unknown_account_404(client):
    res = await client.get("/api/v1/analytics/distribution?account_id=nonexistent-account")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"


@pytest.mark.asyncio
async def test_analytics_distribution_valid_account_unchanged(client):
    account_id = await _create_account(client, "Dist Valid Acc")
    await _create_manual_trade(client, account_id, pnl=50.0)
    await _create_manual_trade(client, account_id, pnl=-20.0)

    res = await client.get(f"/api/v1/analytics/distribution?account_id={account_id}")
    assert res.status_code == 200
    assert len(res.json()["data"]) >= 1


# ---------------------------------------------------------------------------
# 6. sort_by whitelist
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_sort_by_whitelist(client):
    account_id = await _create_account(client, "Sort Whitelist Acc")
    await _create_manual_trade(client, account_id, pnl=10.0)
    await _create_manual_trade(client, account_id, pnl=-5.0)

    # Valid whitelisted fields work, including ordering direction
    ok = await client.get(
        f"/api/v1/trades?account_id={account_id}&sort_by=net_pnl&sort_order=asc"
    )
    assert ok.status_code == 200
    pnls = [t["net_pnl"] for t in ok.json()["data"]]
    assert pnls == sorted(pnls)

    ok2 = await client.get(f"/api/v1/trades?account_id={account_id}&sort_by=symbol")
    assert ok2.status_code == 200

    # Invalid field -> 422, no silent fallback
    bad = await client.get(f"/api/v1/trades?account_id={account_id}&sort_by=id")
    assert bad.status_code == 422

    injected = await client.get(
        f"/api/v1/trades?account_id={account_id}&sort_by=net_pnl;DROP TABLE trades"
    )
    assert injected.status_code == 422


@pytest.mark.asyncio
async def test_sort_by_adversarial_vectors(client):
    """P5.5: dunder/relationship/injection strings all rejected as 422, never 500."""
    account_id = await _create_account(client, "Sort Probe Acc")
    await _create_manual_trade(client, account_id, pnl=10.0)

    for bad in (
        "__dict__",
        "__class__",
        "account",
        "tags",
        "annotation",
        "1=1",
        " ",
        "",
    ):
        res = await client.get(
            f"/api/v1/trades?account_id={account_id}", params={"sort_by": bad}
        )
        assert res.status_code == 422, f"sort_by={bad!r} -> {res.status_code}"

    for good in ("close_time", "net_pnl", "symbol", "ticket", "result", "created_at"):
        res = await client.get(f"/api/v1/trades?account_id={account_id}&sort_by={good}")
        assert res.status_code == 200, f"sort_by={good!r} -> {res.status_code}"


# ---------------------------------------------------------------------------
# 7. Import pagination hardening
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_imports_pagination_validation_and_meta(client):
    account_id = await _create_account(client, "Imports Pagination Acc")
    batch_id = await _stage_import(client, account_id)
    commit_res = await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")
    assert commit_res.status_code == 200

    # page_size above the 100 cap -> 422
    too_big = await client.get(f"/api/v1/imports?account_id={account_id}&page_size=101")
    assert too_big.status_code == 422

    # page below 1 -> 422
    zero = await client.get(f"/api/v1/imports?account_id={account_id}&page=0")
    assert zero.status_code == 422

    # Valid request returns pagination metadata
    ok = await client.get(f"/api/v1/imports?account_id={account_id}&page=1&page_size=20")
    assert ok.status_code == 200
    assert ok.json()["meta"]["total_count"] == 1
    assert ok.json()["meta"]["page"] == 1
    assert ok.json()["meta"]["page_size"] == 20
    assert len(ok.json()["data"]) == 1

    # P5.5: page/page_size bounds edge cases all 422
    for params in ({"page": -1}, {"page_size": 100000}):
        res = await client.get(f"/api/v1/imports?account_id={account_id}", params=params)
        assert res.status_code == 422, f"params={params} -> {res.status_code}"

    # Page beyond the last returns an empty page with accurate metadata
    beyond = await client.get(f"/api/v1/imports?account_id={account_id}&page=5&page_size=20")
    assert beyond.status_code == 200
    assert beyond.json()["data"] == []
    assert beyond.json()["meta"]["total_count"] == 1


# ---------------------------------------------------------------------------
# 8. Trade export: happy path + isolation (actual existing contract)
# ---------------------------------------------------------------------------

CSV_TWO_TRADES = (
    "Ticket,Open Time,Type,Size,Item,Open Price,S / L,T / P,Close Time,Close Price,Commission,Taxes,Swap,Profit\n"
    "88001,2025.05.14 10:00:00,buy,0.10,EURUSD,1100.00,0.00,0.00,2025.05.14 11:00:00,1110.00,-0.50,0.00,0.00,10.00\n"
    "88002,2025.05.15 10:00:00,sell,0.10,GBPUSD,1500.00,0.00,0.00,2025.05.15 12:00:00,1490.00,-0.50,0.00,0.00,5.00\n"
).encode("utf-8")


@pytest.mark.asyncio
async def test_trade_export_happy_path(client):
    account_id = await _create_account(client, "Export Happy Acc")

    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={"file": ("two_trades.csv", CSV_TWO_TRADES, "text/csv")},
    )
    batch_id = preview.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={account_id}")

    export = await client.get(f"/api/v1/trades/export?account_id={account_id}")
    assert export.status_code == 200
    assert export.headers["content-type"].startswith("text/csv")
    body = export.text
    assert "88001" in body and "88002" in body
    assert "EURUSD" in body


@pytest.mark.asyncio
async def test_trade_export_account_isolation(client):
    acc_a = await _create_account(client, "Export Iso A")
    acc_b = await _create_account(client, "Export Iso B")

    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": acc_a},
        files={"file": ("two_trades.csv", CSV_TWO_TRADES, "text/csv")},
    )
    batch_id = preview.json()["data"]["batch_id"]
    await client.post(f"/api/v1/imports/{batch_id}/commit?account_id={acc_a}")

    # Account B's export must not contain Account A's rows
    export_b = await client.get(f"/api/v1/trades/export?account_id={acc_b}")
    assert export_b.status_code == 200
    assert "88001" not in export_b.text
    assert "88002" not in export_b.text

    # Account A still exports its own data
    export_a = await client.get(f"/api/v1/trades/export?account_id={acc_a}")
    assert "88001" in export_a.text


# ---------------------------------------------------------------------------
# 9. Service-layer isolation (direct invocation, bypassing the router)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_service_layer_enforces_ownership_without_router(client, db_session):
    """Ownership is enforced in the service layer itself, not only at the router."""
    from app.core.exceptions import NotFoundException
    from app.schemas.tag import TagUpdate
    from app.services.capital_event_service import CapitalEventService
    from app.services.tag_service import TagService
    from app.services.trade_service import TradeService

    acc_a = await _create_account(client, "Svc A")
    acc_b = await _create_account(client, "Svc B")
    trade_id = await _create_manual_trade(client, acc_a)
    tag_id = await _create_tag(client, acc_a, "Svc Tag")
    event_id = await _create_capital_event(client, acc_a, 100.0)

    with pytest.raises(NotFoundException):
        await TradeService.delete_trade(db_session, trade_id, account_id=acc_b)
    with pytest.raises(NotFoundException):
        await TagService.update_tag(db_session, tag_id, TagUpdate(name="Hijack"), account_id=acc_b)
    with pytest.raises(NotFoundException):
        await TagService.delete_tag(db_session, tag_id, account_id=acc_b)
    with pytest.raises(NotFoundException):
        await CapitalEventService.delete_capital_event(db_session, event_id, account_id=acc_b)

    # None of the wrong-account service calls mutated anything
    trade = (await client.get(f"/api/v1/trades/{trade_id}?account_id={acc_a}")).json()["data"]
    assert trade["net_pnl"] == 100.0
    tags_a = (await client.get(f"/api/v1/tags?account_id={acc_a}")).json()["data"]
    assert [t["name"] for t in tags_a] == ["Svc Tag"]
    events_a = (await client.get(f"/api/v1/accounts/{acc_a}/capital-events")).json()["data"]
    assert len(events_a) == 1


# ---------------------------------------------------------------------------
# 10. Trade update PATCH semantics: absent fields stay untouched
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_trade_patch_absent_fields_untouched(client):
    account_id = await _create_account(client, "Patch Semantics Acc")
    trade_id = await _create_manual_trade(client, account_id, pnl=100.0)

    # Update only net_pnl; result/date must not change
    res = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={account_id}", json={"net_pnl": 250.0}
    )
    assert res.status_code == 200
    updated = res.json()["data"]
    assert updated["net_pnl"] == 250.0
    assert updated["result"] == "WIN"  # absent -> unchanged
    assert "10:00" in updated["close_time"]  # absent -> unchanged

    # Explicit null symbol clears it (manual trade has symbol None already)
    clear_symbol = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={account_id}",
        json={"symbol": "btcusd"},
    )
    assert clear_symbol.json()["data"]["symbol"] == "BTCUSD"

    clear_symbol2 = await client.patch(
        f"/api/v1/trades/{trade_id}?account_id={account_id}",
        json={"symbol": ""},
    )
    assert clear_symbol2.json()["data"]["symbol"] is None
