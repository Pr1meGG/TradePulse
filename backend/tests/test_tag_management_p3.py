import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_successful_tag_rename(client: AsyncClient):
    """1. Test successful tag renaming via PATCH /api/v1/tags/{tag_id}."""
    # Create account
    acc = await client.post("/api/v1/accounts", json={"name": "Tag Rename Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    # Create tag
    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_id, "name": "Breakout", "color": "#10B981"},
    )
    assert tag_res.status_code == 201
    tag_id = tag_res.json()["data"]["id"]

    # Patch rename
    patch_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"name": "Range Breakout"},
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()["data"]
    assert updated["id"] == tag_id
    assert updated["name"] == "Range Breakout"
    assert updated["color"] == "#10B981"


@pytest.mark.asyncio
async def test_successful_tag_color_update(client: AsyncClient):
    """2. Test successful tag color update via PATCH /api/v1/tags/{tag_id}."""
    acc = await client.post("/api/v1/accounts", json={"name": "Tag Color Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_id, "name": "Scalp", "color": "#3B82F6"},
    )
    tag_id = tag_res.json()["data"]["id"]

    # Patch color
    patch_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"color": "#F59E0B"},
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()["data"]
    assert updated["id"] == tag_id
    assert updated["name"] == "Scalp"
    assert updated["color"] == "#F59E0B"


@pytest.mark.asyncio
async def test_simultaneous_name_and_color_update(client: AsyncClient):
    """3. Test simultaneous name and color update via PATCH /api/v1/tags/{tag_id}."""
    acc = await client.post("/api/v1/accounts", json={"name": "Tag Both Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_id, "name": "Initial Name", "color": "#3B82F6"},
    )
    tag_id = tag_res.json()["data"]["id"]

    # Patch both
    patch_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"name": "Trend Following", "color": "#8B5CF6"},
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()["data"]
    assert updated["name"] == "Trend Following"
    assert updated["color"] == "#8B5CF6"


@pytest.mark.asyncio
async def test_nonexistent_tag_edit(client: AsyncClient):
    """4. Test editing a nonexistent tag returns 404."""
    acc = await client.post("/api/v1/accounts", json={"name": "Tag 404 Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    patch_res = await client.patch(
        "/api/v1/tags/non-existent-tag-id",
        params={"account_id": account_id},
        json={"name": "New Name"},
    )
    assert patch_res.status_code == 404


@pytest.mark.asyncio
async def test_cross_account_edit_isolation(client: AsyncClient):
    """5. Test that Account B cannot edit a tag belonging to Account A (returns 404)."""
    acc_a = await client.post("/api/v1/accounts", json={"name": "Account A", "currency": "USD"})
    account_a_id = acc_a.json()["data"]["id"]

    acc_b = await client.post("/api/v1/accounts", json={"name": "Account B", "currency": "USD"})
    account_b_id = acc_b.json()["data"]["id"]

    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_a_id, "name": "Account A Strategy", "color": "#3B82F6"},
    )
    tag_a_id = tag_res.json()["data"]["id"]

    # Attempt edit using account_b_id
    patch_res = await client.patch(
        f"/api/v1/tags/{tag_a_id}",
        params={"account_id": account_b_id},
        json={"name": "Hijacked Tag"},
    )
    assert patch_res.status_code == 404

    # Verify tag in Account A remains unchanged
    get_res = await client.get("/api/v1/tags", params={"account_id": account_a_id})
    tags = get_res.json()["data"]
    matching = [t for t in tags if t["id"] == tag_a_id]
    assert len(matching) == 1
    assert matching[0]["name"] == "Account A Strategy"


@pytest.mark.asyncio
async def test_invalid_name_validation(client: AsyncClient):
    """6. Test that empty, whitespace-only, or overly long names fail validation."""
    acc = await client.post("/api/v1/accounts", json={"name": "Tag Val Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_id, "name": "Valid Tag", "color": "#3B82F6"},
    )
    tag_id = tag_res.json()["data"]["id"]

    # Empty name
    empty_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"name": ""},
    )
    assert empty_res.status_code == 422

    # Whitespace only
    ws_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"name": "   "},
    )
    assert ws_res.status_code == 422

    # Too long (>50 chars)
    long_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"name": "A" * 51},
    )
    assert long_res.status_code == 422


@pytest.mark.asyncio
async def test_invalid_color_validation(client: AsyncClient):
    """7. Test that empty, whitespace-only, or overly long colors fail validation."""
    acc = await client.post("/api/v1/accounts", json={"name": "Color Val Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    tag_res = await client.post(
        "/api/v1/tags",
        json={"account_id": account_id, "name": "Color Tag", "color": "#3B82F6"},
    )
    tag_id = tag_res.json()["data"]["id"]

    # Empty color
    empty_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"color": ""},
    )
    assert empty_res.status_code == 422

    # Whitespace color
    ws_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"color": "   "},
    )
    assert ws_res.status_code == 422

    # Too long color (>20 chars)
    long_res = await client.patch(
        f"/api/v1/tags/{tag_id}",
        params={"account_id": account_id},
        json={"color": "#123456789012345678901"},
    )
    assert long_res.status_code == 422


@pytest.mark.asyncio
async def test_duplicate_name_collision_handling(client: AsyncClient):
    """8. Test duplicate tag name uniqueness within account (409) while allowing same name across different accounts."""
    # Account 1
    acc1 = await client.post("/api/v1/accounts", json={"name": "Acc 1", "currency": "USD"})
    acc1_id = acc1.json()["data"]["id"]

    tag1 = await client.post(
        "/api/v1/tags", json={"account_id": acc1_id, "name": "Momentum", "color": "#3B82F6"}
    )
    tag1_id = tag1.json()["data"]["id"]

    tag2 = await client.post(
        "/api/v1/tags", json={"account_id": acc1_id, "name": "Mean Reversion", "color": "#10B981"}
    )
    tag2_id = tag2.json()["data"]["id"]

    # Rename tag2 to "Momentum" -> 409 Conflict
    dup_res = await client.patch(
        f"/api/v1/tags/{tag2_id}",
        params={"account_id": acc1_id},
        json={"name": "Momentum"},
    )
    assert dup_res.status_code == 409

    # Account 2: can create and rename to "Momentum" independently
    acc2 = await client.post("/api/v1/accounts", json={"name": "Acc 2", "currency": "USD"})
    acc2_id = acc2.json()["data"]["id"]

    tag_acc2 = await client.post(
        "/api/v1/tags", json={"account_id": acc2_id, "name": "Other Tag", "color": "#EF4444"}
    )
    tag_acc2_id = tag_acc2.json()["data"]["id"]

    patch_acc2 = await client.patch(
        f"/api/v1/tags/{tag_acc2_id}",
        params={"account_id": acc2_id},
        json={"name": "Momentum"},
    )
    assert patch_acc2.status_code == 200
    assert patch_acc2.json()["data"]["name"] == "Momentum"


@pytest.mark.asyncio
async def test_existing_delete_behavior(client: AsyncClient):
    """9. Test standard tag deletion removes the tag."""
    acc = await client.post("/api/v1/accounts", json={"name": "Delete Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    tag_res = await client.post(
        "/api/v1/tags", json={"account_id": account_id, "name": "To Delete", "color": "#EF4444"}
    )
    tag_id = tag_res.json()["data"]["id"]

    del_res = await client.delete(f"/api/v1/tags/{tag_id}", params={"account_id": account_id})
    assert del_res.status_code == 200
    assert del_res.json()["data"]["deleted"] is True

    # Confirm it's gone
    list_res = await client.get("/api/v1/tags", params={"account_id": account_id})
    tags = list_res.json()["data"]
    assert not any(t["id"] == tag_id for t in tags)


@pytest.mark.asyncio
async def test_cross_account_delete_isolation(client: AsyncClient):
    """10. Test that Account B cannot delete a tag belonging to Account A (returns 404)."""
    acc_a = await client.post("/api/v1/accounts", json={"name": "Delete Acc A", "currency": "USD"})
    acc_a_id = acc_a.json()["data"]["id"]

    acc_b = await client.post("/api/v1/accounts", json={"name": "Delete Acc B", "currency": "USD"})
    acc_b_id = acc_b.json()["data"]["id"]

    tag = await client.post(
        "/api/v1/tags", json={"account_id": acc_a_id, "name": "Protected Tag", "color": "#3B82F6"}
    )
    tag_id = tag.json()["data"]["id"]

    # Attempt delete with acc_b_id
    del_res = await client.delete(f"/api/v1/tags/{tag_id}", params={"account_id": acc_b_id})
    assert del_res.status_code == 404

    # Tag in Account A remains intact
    list_res = await client.get("/api/v1/tags", params={"account_id": acc_a_id})
    tags = list_res.json()["data"]
    assert any(t["id"] == tag_id for t in tags)


@pytest.mark.asyncio
async def test_deleting_tag_preserves_trades(client: AsyncClient):
    """11. Test that deleting a tag NEVER deletes trades."""
    acc = await client.post("/api/v1/accounts", json={"name": "Preserve Trade Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    tag_res = await client.post(
        "/api/v1/tags", json={"account_id": account_id, "name": "Strategy A", "color": "#10B981"}
    )
    tag_id = tag_res.json()["data"]["id"]

    # Create a trade
    trade_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-09-28T10:00:00Z",
            "result": "WIN",
            "net_pnl": 150.0,
            "symbol": "EURUSD",
        },
    )
    trade_id = trade_res.json()["data"]["id"]

    # Tag the trade
    annot_res = await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"tag_ids": [tag_id], "notes": "Trade with Strategy A"},
    )
    assert annot_res.status_code == 200
    assert len(annot_res.json()["data"]["tags"]) == 1

    # Delete the tag
    del_res = await client.delete(f"/api/v1/tags/{tag_id}", params={"account_id": account_id})
    assert del_res.status_code == 200

    # Trade MUST still exist
    get_trade = await client.get(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    assert get_trade.status_code == 200
    trade_data = get_trade.json()["data"]
    assert trade_data["id"] == trade_id
    assert trade_data["net_pnl"] == 150.0
    assert trade_data["annotation"]["notes"] == "Trade with Strategy A"


@pytest.mark.asyncio
async def test_deleting_tag_removes_associations_correctly(client: AsyncClient):
    """12. Test that deleting a tag removes its association from trade annotations without deleting the trade or other tags."""
    acc = await client.post("/api/v1/accounts", json={"name": "Assoc Acc", "currency": "USD"})
    account_id = acc.json()["data"]["id"]

    # Create Tag 1 and Tag 2
    tag1 = await client.post(
        "/api/v1/tags", json={"account_id": account_id, "name": "Tag One", "color": "#3B82F6"}
    )
    tag1_id = tag1.json()["data"]["id"]

    tag2 = await client.post(
        "/api/v1/tags", json={"account_id": account_id, "name": "Tag Two", "color": "#EC4899"}
    )
    tag2_id = tag2.json()["data"]["id"]

    # Create trade with both tags
    trade_res = await client.post(
        "/api/v1/trades/manual",
        json={
            "account_id": account_id,
            "date": "2026-09-28T11:00:00Z",
            "result": "WIN",
            "net_pnl": 200.0,
            "symbol": "GBPUSD",
        },
    )
    trade_id = trade_res.json()["data"]["id"]

    await client.patch(
        f"/api/v1/trades/{trade_id}/annotations?account_id={account_id}",
        json={"tag_ids": [tag1_id, tag2_id], "notes": "Dual tagged trade"},
    )

    # Delete Tag 1
    del_res = await client.delete(f"/api/v1/tags/{tag1_id}", params={"account_id": account_id})
    assert del_res.status_code == 200

    # Fetch trade: should now only have Tag 2
    get_trade = await client.get(f"/api/v1/trades/{trade_id}?account_id={account_id}")
    trade_data = get_trade.json()["data"]
    remaining_tags = trade_data["tags"]
    assert len(remaining_tags) == 1
    assert remaining_tags[0]["id"] == tag2_id
    assert remaining_tags[0]["name"] == "Tag Two"
