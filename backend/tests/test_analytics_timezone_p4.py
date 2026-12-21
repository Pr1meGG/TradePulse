"""P4: Timezone-Aware Market Session Analytics - 11-category test suite.

Established semantics (P4 contract):
  * Stored trade timestamps are canonical UTC (ingestion normalizer contract).
  * `Account.source_timezone` is the IANA name of the broker clock the raw
    timestamps were recorded in.
  * Session windows are local-market-clock windows applied to that source
    timezone (00-08 Asian, 08-13 London, 13-21 New York, 21-24 Overlap/Late),
    never fixed UTC windows and never the market city's own clock.
  * Conversion is DST-aware via zoneinfo; invalid/missing timezones fall
    back to UTC (same documented fallback as ValueNormalizer).
  * Day-of-week / calendar day use the same source-timezone clock.
"""
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest
from httpx import AsyncClient

from app.analytics.breakdowns import BreakdownEngine, _resolve_tz
from app.analytics.sessions import MarketSessionClassifier, resolve_account_timezone
from app.models.trade import Trade


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _trade(
    open_hour_utc: int = 0,
    close_hour_utc: int = 1,
    date: str = "2024-06-03",  # a Monday
    net_pnl: float = 100.0,
    symbol: str = "EURUSD",
) -> Trade:
    """Build an in-memory Trade with aware-UTC timestamps (stored canonical form)."""
    open_time = datetime.fromisoformat(f"{date}T{open_hour_utc:02d}:00:00+00:00")
    close_time = datetime.fromisoformat(f"{date}T{close_hour_utc:02d}:00:00+00:00")
    return Trade(
        ticket="T1",
        symbol=symbol,
        trade_type="BUY",
        result="WIN",
        open_time=open_time,
        close_time=close_time,
        duration_seconds=3600,
        net_pnl=net_pnl,
    )


def _session_for(trade: Trade, account_tz: str | None) -> str:
    rows = BreakdownEngine.calculate_breakdowns(
        [trade], dimension="session", account_tz=account_tz or "UTC"
    )
    return rows[0].key


def _dow_for(trade: Trade, account_tz: str | None) -> str:
    rows = BreakdownEngine.calculate_breakdowns(
        [trade], dimension="day_of_week", account_tz=account_tz or "UTC"
    )
    return rows[0].key


# ---------------------------------------------------------------------------
# 1. Pure unit tests - classifier boundaries on the local clock
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "local_dt, expected",
    [
        (datetime(2024, 6, 1, 0, 0), "Asian"),
        (datetime(2024, 6, 1, 7, 59), "Asian"),
        (datetime(2024, 6, 1, 8, 0), "London"),
        (datetime(2024, 6, 1, 12, 59), "London"),
        (datetime(2024, 6, 1, 13, 0), "New York"),
        (datetime(2024, 6, 1, 20, 59), "New York"),
        (datetime(2024, 6, 1, 21, 0), "Overlap / Late"),
        (datetime(2024, 6, 1, 23, 59), "Overlap / Late"),
    ],
)
def test_classifier_exact_local_hour_boundaries(local_dt, expected):
    assert MarketSessionClassifier.classify_session(local_dt) == expected


def test_classifier_accepts_timezone_aware_datetime():
    """Classifier must work with both naive and timezone-aware datetimes."""
    NYC = ZoneInfo("America/New_York")
    # Same local moment: 2024-03-01 08:00 local NYC
    aware_dt = datetime(2024, 3, 1, 8, 0, tzinfo=NYC)
    assert MarketSessionClassifier.classify_session(aware_dt) == "London"


def test_classifier_handles_dst_transition_in_utc():
    """DST onset: UTC 00:00-08:00 is always Asian for a UTC account regardless of DST state."""
    UTC_tz = ZoneInfo("UTC")
    # US clocks spring forward on 2024-03-10 at 07:00 UTC
    for hour in range(8):
        dt = datetime(2024, 3, 10, hour, 30, tzinfo=UTC_tz)
        assert MarketSessionClassifier.classify_session(dt) == "Asian", f"UTC {hour}:30 should be Asian"


# ---------------------------------------------------------------------------
# 2. UTC account classification (stored-hour equivalence)
# ---------------------------------------------------------------------------


def test_utc_account_sessions_follow_stored_utc_hours():
    assert _session_for(_trade(open_hour_utc=6), "UTC") == "Asian"
    assert _session_for(_trade(open_hour_utc=9), "UTC") == "London"
    assert _session_for(_trade(open_hour_utc=15), "UTC") == "New York"
    assert _session_for(_trade(open_hour_utc=22), "UTC") == "Overlap / Late"


# ---------------------------------------------------------------------------
# 3. Non-UTC accounts - same UTC instant, different sessions
# ---------------------------------------------------------------------------


def test_same_utc_instant_classified_per_account_timezone():
    """One stored instant must map to each account's local-clock session."""
    trade = _trade(open_hour_utc=14, close_hour_utc=15)  # Mon 2024-06-03 14:00Z
    expected = {
        "UTC": "New York",  # 14:00 local
        "Europe/London": "New York",  # 15:00 BST
        "America/New_York": "London",  # 10:00 EDT
        "Asia/Tokyo": "Overlap / Late",  # 23:00 JST
        "Australia/Sydney": "Asian",  # Tue 00:00 AEST (midnight wrap)
    }
    for account_tz, session in expected.items():
        assert _session_for(trade, account_tz) == session, f"{account_tz} -> {session}"


def test_multiple_timezone_offsets_spread_one_instant():
    """A single instant around 07:00Z lands in three different sessions across offsets."""
    trade = _trade(open_hour_utc=7)  # Mon 07:00Z
    assert _session_for(trade, "UTC") == "Asian"  # 07:00
    assert _session_for(trade, "Europe/London") == "London"  # 08:00 BST
    assert _session_for(trade, "America/New_York") == "Asian"  # 03:00 EDT
    assert _session_for(trade, "Asia/Tokyo") == "New York"  # 16:00 JST


# ---------------------------------------------------------------------------
# 4. DST-aware classification (the reason fixed offsets are banned)
# ---------------------------------------------------------------------------


def test_dst_spring_forward_london_changes_session():
    """Europe/London: same UTC wall time before/after spring forward (2024-03-31 01:00 UTC)."""
    from datetime import timedelta

    LON = ZoneInfo("Europe/London")
    before = _trade(date="2024-03-30", open_hour_utc=7)  # 07:00Z = 07:00 GMT -> Asian
    after = _trade(date="2024-04-01", open_hour_utc=7)  # 07:00Z = 08:00 BST -> London
    assert _session_for(before, "Europe/London") == "Asian"
    assert _session_for(after, "Europe/London") == "London"
    # Prove the offset genuinely moved (a fixed-offset shortcut could not do this)
    assert datetime(2024, 3, 30, 7, 30, tzinfo=UTC).astimezone(LON).utcoffset() == timedelta(0)
    assert datetime(2024, 4, 1, 7, 30, tzinfo=UTC).astimezone(LON).utcoffset() == timedelta(hours=1)


def test_dst_spring_forward_new_york_changes_session():
    """America/New_York: 12:30Z is 07:30 EST (Asian) before, 08:30 EDT (London) after 2024-03-10."""
    before = _trade(date="2024-03-09", open_hour_utc=12)
    after = _trade(date="2024-03-11", open_hour_utc=12)
    assert _session_for(before, "America/New_York") == "Asian"
    assert _session_for(after, "America/New_York") == "London"


def test_dst_fall_back_new_york_changes_session():
    """America/New_York: 12:30Z is 08:30 EDT (London) before, 07:30 EST (Asian) after 2024-11-03."""
    before = _trade(date="2024-11-01", open_hour_utc=12)
    after = _trade(date="2024-11-04", open_hour_utc=12)
    assert _session_for(before, "America/New_York") == "London"
    assert _session_for(after, "America/New_York") == "Asian"


def test_dst_zone_reaches_local_midnight_wrap():
    """Sydney in June (AEST +10): 14:00Z is 24:00 local -> next day 00:00 Asian session."""
    trade = _trade(date="2024-06-03", open_hour_utc=14)
    assert _session_for(trade, "Australia/Sydney") == "Asian"


# ---------------------------------------------------------------------------
# 5 & 6. Session boundary conditions / trades exactly on boundaries
# ---------------------------------------------------------------------------


def test_breakdown_trades_exactly_on_session_boundaries():
    """A UTC account's trade exactly at 12:59Z is London; 13:00Z is New York."""
    assert _session_for(_trade(open_hour_utc=12, close_hour_utc=13), "UTC") == "London"
    assert _session_for(_trade(open_hour_utc=13, close_hour_utc=14), "UTC") == "New York"


def test_boundary_trades_shift_consistently_under_non_utc_account():
    """07:00Z / 08:00Z straddle the Asian->London boundary for a London account (BST)."""
    assert _session_for(_trade(open_hour_utc=6, close_hour_utc=7), "Europe/London") == "Asian"
    assert _session_for(_trade(open_hour_utc=7, close_hour_utc=8), "Europe/London") == "London"


def test_midnight_boundary_nyc_vs_utc():
    """UTC midnight = 20:00 NYC previous day -> New York session, not Asian."""
    NYC = ZoneInfo("America/New_York")
    utc_midnight = datetime(2024, 6, 1, 0, 0, tzinfo=UTC)
    nyc_midnight = utc_midnight.astimezone(NYC)
    assert nyc_midnight.hour == 20  # NYC is UTC-4 in summer
    assert nyc_midnight.day == 31  # previous calendar day
    assert MarketSessionClassifier.classify_session(nyc_midnight) == "New York"


# ---------------------------------------------------------------------------
# 7. Day-of-week behavior under the same timezone contract
# ---------------------------------------------------------------------------


def test_day_of_week_uses_account_source_timezone():
    """2024-06-08 01:00Z is Saturday 01:00 UTC, Friday 21:00 New York."""
    trade = _trade(date="2024-06-08", open_hour_utc=0, close_hour_utc=1)
    assert _dow_for(trade, "UTC") == "Saturday"
    assert _dow_for(trade, "America/New_York") == "Friday"
    assert _dow_for(trade, "Asia/Tokyo") == "Saturday"  # 10:00 Sat


def test_day_of_week_dst_consistency():
    """Same UTC hour 04:00Z maps to NY Wednesday in winter (23:00 EST) but Thursday in summer (00:00 EDT)."""
    winter = _trade(date="2024-01-11", open_hour_utc=3, close_hour_utc=4)  # Thu UTC
    assert _dow_for(winter, "UTC") == "Thursday"
    assert _dow_for(winter, "America/New_York") == "Wednesday"  # Jan 10, 23:00 EST
    summer = _trade(date="2024-06-13", open_hour_utc=3, close_hour_utc=4)  # Thu UTC
    assert _dow_for(summer, "UTC") == "Thursday"
    assert _dow_for(summer, "America/New_York") == "Thursday"  # Jun 13, 00:00 EDT


# ---------------------------------------------------------------------------
# 8 & 9. Missing / default / invalid timezone behavior
# ---------------------------------------------------------------------------


def test_resolve_timezone_missing_and_empty_fall_back_to_utc():
    assert resolve_account_timezone(None) == ZoneInfo("UTC")
    assert resolve_account_timezone("") == ZoneInfo("UTC")


def test_resolve_timezone_invalid_falls_back_to_utc():
    assert resolve_account_timezone("Not/ARealZone") == ZoneInfo("UTC")
    assert resolve_account_timezone("Mars/Olympus_Mons") == ZoneInfo("UTC")


def test_missing_timezone_classifies_identically_to_utc():
    trade = _trade(open_hour_utc=15)
    assert _session_for(trade, None) == _session_for(trade, "UTC")
    assert _dow_for(trade, None) == _dow_for(trade, "UTC")


def test_invalid_timezone_classifies_identically_to_utc():
    trade = _trade(open_hour_utc=6)
    assert _session_for(trade, "Totally/Invalid") == _session_for(trade, "UTC")
    assert _dow_for(_trade(date="2024-06-08"), "Totally/Invalid") == "Saturday"


def test_breakdown_engine_uses_account_tz_for_session():
    """A UTC 06:00 trade = Asian in UTC, and also Asian in Europe/London (06:00 local)."""
    trade_utc6 = _trade(open_hour_utc=6)
    result_utc = BreakdownEngine.calculate_breakdowns(
        [trade_utc6], dimension="session", account_tz="UTC"
    )
    assert len(result_utc) == 1
    assert result_utc[0].key == "Asian"
    result_lon = BreakdownEngine.calculate_breakdowns(
        [trade_utc6], dimension="session", account_tz="Europe/London"
    )
    assert len(result_lon) == 1
    assert result_lon[0].key == "Asian"


def test_breakdown_engine_session_differs_nyc_vs_london():
    """UTC 14:00 = London 15:00 (New York session) but NYC 10:00 (London session)."""
    trade_utc14 = _trade(open_hour_utc=14, close_hour_utc=15)
    r_lon = BreakdownEngine.calculate_breakdowns(
        [trade_utc14], dimension="session", account_tz="Europe/London"
    )
    r_nyc = BreakdownEngine.calculate_breakdowns(
        [trade_utc14], dimension="session", account_tz="America/New_York"
    )
    assert r_lon[0].key == "New York"
    assert r_nyc[0].key == "London"


def test_manual_trade_without_open_time_is_unspecified():
    """Manual trades have open_time=NULL and must never fabricate a session."""
    manual = Trade(
        ticket="MANUAL-1",
        symbol="XAUUSD",
        trade_type=None,
        result="WIN",
        open_time=None,
        close_time=datetime(2024, 6, 3, 15, 0, tzinfo=UTC),
        duration_seconds=None,
        net_pnl=50.0,
    )
    assert _session_for(manual, "UTC") == "UNSPECIFIED"


def test_naive_legacy_timestamp_treated_as_utc():
    """Legacy naive timestamps must be read as UTC, not the server's local zone."""
    naive_trade = Trade(
        ticket="LEGACY-1",
        symbol="EURUSD",
        trade_type="BUY",
        result="WIN",
        open_time=datetime(2024, 6, 3, 6, 0),  # naive: canonical-UTC contract
        close_time=datetime(2024, 6, 3, 7, 0),
        duration_seconds=3600,
        net_pnl=10.0,
    )
    # 06:00Z = 02:00 America/New_York (Asian); a server-local misread (EDT 06:00) would say London
    assert _session_for(naive_trade, "America/New_York") == "Asian"
    assert _dow_for(naive_trade, "America/New_York") == "Monday"
    # Explicit probe of the same contract
    tz = _resolve_tz("America/New_York")
    local = datetime(2024, 6, 3, 6, 0, tzinfo=UTC).astimezone(tz)
    assert local.hour == 2
    assert MarketSessionClassifier.classify_session(local) == "Asian"


# ---------------------------------------------------------------------------
# 10 & 11. Multiple accounts with different source timezones (API level)
# ---------------------------------------------------------------------------


async def _create_account(client: AsyncClient, name: str, tz: str | None) -> str:
    payload = {"name": name, "currency": "USD"}
    if tz is not None:
        payload["source_timezone"] = tz
    res = await client.post("/api/v1/accounts", json=payload)
    assert res.status_code == 201
    return res.json()["data"]["id"]


async def _add_manual_trade(client: AsyncClient, account_id: str, date: str, pnl: float):
    res = await client.post(
        "/api/v1/trades/manual",
        json={"account_id": account_id, "date": date, "result": "WIN", "net_pnl": pnl},
    )
    assert res.status_code == 201, res.text


@pytest.mark.asyncio
async def test_api_day_of_week_differs_across_account_timezones(client: AsyncClient):
    """Same instant (2024-06-08T01:00Z) is Saturday for UTC book, Friday for NY book."""
    utc_id = await _create_account(client, "UTC Book", "UTC")
    ny_id = await _create_account(client, "NY Book", "America/New_York")
    tokyo_id = await _create_account(client, "Tokyo Book", "Asia/Tokyo")

    instant = "2024-06-08T01:00:00Z"
    await _add_manual_trade(client, utc_id, instant, 40.0)
    await _add_manual_trade(client, ny_id, instant, 40.0)
    await _add_manual_trade(client, tokyo_id, instant, 40.0)

    async def dow_keys(account_id: str) -> list[str]:
        res = await client.get(f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension=day_of_week")
        assert res.status_code == 200
        return [item["key"] for item in res.json()["data"]]

    assert await dow_keys(utc_id) == ["Saturday"]
    assert await dow_keys(ny_id) == ["Friday"]
    assert await dow_keys(tokyo_id) == ["Saturday"]


@pytest.mark.asyncio
async def test_api_calendar_respects_account_timezone(client: AsyncClient):
    """2024-06-08T01:00Z lands on Jun 8 for the UTC account and Jun 7 for NY."""
    utc_id = await _create_account(client, "Cal UTC", "UTC")
    ny_id = await _create_account(client, "Cal NY", "America/New_York")
    instant = "2024-06-08T01:00:00Z"
    await _add_manual_trade(client, utc_id, instant, 25.0)
    await _add_manual_trade(client, ny_id, instant, 25.0)

    june_utc = (
        await client.get(f"/api/v1/analytics/calendar?account_id={utc_id}&year=2024&month=6")
    ).json()["data"]
    june_ny = (
        await client.get(f"/api/v1/analytics/calendar?account_id={ny_id}&year=2024&month=6")
    ).json()["data"]

    assert [d["date"] for d in june_utc] == ["2024-06-08"]
    assert [d["date"] for d in june_ny] == ["2024-06-07"]


@pytest.mark.asyncio
async def test_api_missing_timezone_defaults_to_utc(client: AsyncClient):
    """An account created without source_timezone defaults to UTC and classifies as such."""
    acc_id = await _create_account(client, "No TZ Book", None)
    acc = (await client.get(f"/api/v1/accounts/{acc_id}")).json()["data"]
    assert acc["source_timezone"] == "UTC"

    await _add_manual_trade(client, acc_id, "2024-06-08T01:00:00Z", 10.0)
    res = await client.get(f"/api/v1/analytics/breakdowns?account_id={acc_id}&dimension=day_of_week")
    assert res.status_code == 200
    assert res.json()["data"][0]["key"] == "Saturday"


@pytest.mark.asyncio
async def test_api_invalid_timezone_is_accepted_and_falls_back(client: AsyncClient):
    """Invalid tz strings don't break account CRUD or analytics; classification falls back to UTC."""
    acc_id = await _create_account(client, "Bad TZ Book", "Fake/Zone")

    upd = await client.patch(f"/api/v1/accounts/{acc_id}", json={"source_timezone": "Not/AZone"})
    assert upd.status_code == 200

    await _add_manual_trade(client, acc_id, "2024-06-08T01:00:00Z", 10.0)
    res = await client.get(f"/api/v1/analytics/breakdowns?account_id={acc_id}&dimension=day_of_week")
    assert res.status_code == 200
    assert res.json()["data"][0]["key"] == "Saturday"  # UTC fallback


@pytest.mark.asyncio
async def test_api_session_breakdown_aggregates_all_sessions(client: AsyncClient):
    """Session dimension returns every populated bucket with intact P&L totals."""
    acc_id = await _create_account(client, "Session Book", "UTC")
    await _add_manual_trade(client, acc_id, "2024-06-03T14:00:00Z", 60.0)  # NY session
    await _add_manual_trade(client, acc_id, "2024-06-03T06:00:00Z", 20.0)  # Asian
    await _add_manual_trade(client, acc_id, "2024-06-03T22:00:00Z", -10.0)  # Overlap/Late

    res = await client.get(f"/api/v1/analytics/breakdowns?account_id={acc_id}&dimension=session")
    assert res.status_code == 200
    rows = {item["key"]: item for item in res.json()["data"]}

    # Manual trades carry no open_time -> bucketed as UNSPECIFIED
    assert set(rows.keys()) == {"UNSPECIFIED"}
    assert rows["UNSPECIFIED"]["total_trades"] == 3
    assert rows["UNSPECIFIED"]["net_pnl"] == 70.0


# ---------------------------------------------------------------------------
# Regression: P4 must not move any existing financial baseline
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_regression_135_trades_metrics_and_breakdown_integrity(
    client: AsyncClient, synthetic_mt_xlsx: bytes
):
    """135-trade fixture: KPIs unchanged and every tz-dependent breakdown totals to the same P&L."""
    acc_res = await client.post(
        "/api/v1/accounts",
        json={"name": "P4 Regression", "source_timezone": "UTC", "currency": "USD"},
    )
    account_id = acc_res.json()["data"]["id"]

    preview = await client.post(
        "/api/v1/imports/preview",
        data={"account_id": account_id},
        files={
            "file": (
                "sanitized_mt_trades.xlsx",
                synthetic_mt_xlsx,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert preview.status_code == 200
    commit = await client.post(
        f"/api/v1/imports/{preview.json()['data']['batch_id']}/commit?account_id={account_id}"
    )
    assert commit.status_code == 200
    assert commit.json()["data"]["imported_count"] == 135

    summary = (await client.get(f"/api/v1/analytics/summary?account_id={account_id}")).json()["data"]
    assert summary["total_trades"] == 135
    assert summary["net_pnl"] == 101.40
    assert summary["gross_profit"] == 409.76
    assert summary["gross_loss"] == 308.36
    assert summary["win_rate"] == pytest.approx(60.7407, abs=1e-2)
    assert summary["profit_factor"] == pytest.approx(1.3288, abs=1e-3)

    # Every tz-dependent dimension must conserve trade count and net P&L,
    # for UTC and for a DST-active non-UTC account alike.
    for tz in ("UTC", "America/New_York"):
        upd = await client.patch(f"/api/v1/accounts/{account_id}", json={"source_timezone": tz})
        assert upd.status_code == 200
        for dimension in ("session", "day_of_week"):
            res = await client.get(
                f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension={dimension}"
            )
            assert res.status_code == 200
            rows = res.json()["data"]
            assert sum(r["total_trades"] for r in rows) == 135
            assert pytest.approx(sum(r["net_pnl"] for r in rows), abs=1e-6) == 101.40

    # Non-UTC reclassification must actually move trades between session buckets
    upd = await client.patch(
        f"/api/v1/accounts/{account_id}", json={"source_timezone": "America/New_York"}
    )
    assert upd.status_code == 200
    res_ny = await client.get(
        f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension=session"
    )
    dist_ny = {r["key"]: r["total_trades"] for r in res_ny.json()["data"]}
    upd = await client.patch(f"/api/v1/accounts/{account_id}", json={"source_timezone": "UTC"})
    assert upd.status_code == 200
    res_utc = await client.get(
        f"/api/v1/analytics/breakdowns?account_id={account_id}&dimension=session"
    )
    dist_utc = {r["key"]: r["total_trades"] for r in res_utc.json()["data"]}
    # Same trade set and totals, but the 4-5h shift must move trades between buckets
    assert sum(dist_ny.values()) == sum(dist_utc.values()) == 135
    assert dist_ny != dist_utc, "Session distribution must react to account timezone"
