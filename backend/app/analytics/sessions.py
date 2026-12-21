from datetime import UTC, datetime
from zoneinfo import ZoneInfo

# Canonical storage timezone: every stored trade timestamp is UTC
# (see ValueNormalizer.parse_datetime, the ingestion pipeline contract).
STORAGE_TIMEZONE = UTC

# Documented fallback (matching ValueNormalizer and _resolve_tz):
# an account with an invalid/unknown source_timezone string is treated as UTC.
DEFAULT_TIMEZONE = UTC

# Session boundary semantics (documented product contract):
# Sessions are local-market-clock windows applied to the account's
# source timezone (the broker clock the timestamps were recorded in),
# NOT fixed UTC windows and NOT the market city's own timezone:
#   - Asian:        00:00 - 07:59 local  (Tokyo, Sydney, Hong Kong)
#   - London:       08:00 - 12:59 local  (London Morning / Frankfurt)
#   - New York:     13:00 - 20:59 local  (US Regular & Overlap)
#   - Overlap/Late: 21:00 - 23:59 local  (NY Close / Pacific Roll)
# Converting the canonical UTC timestamp into the account's IANA
# timezone is DST-aware by construction (zoneinfo), so boundaries
# stay glued to the broker's local clock across DST transitions.


def resolve_account_timezone(account_tz: str | None) -> ZoneInfo:
    """Resolve an account's source_timezone to a ZoneInfo, falling back to UTC.

    The fallback mirrors ValueNormalizer.parse_datetime: unparseable
    timezone strings (legacy/garbage rows) are treated as UTC rather than
    raising, keeping analytics available for every account. `None` also
    resolves to UTC, matching the model's documented default.
    """
    if account_tz:
        try:
            return ZoneInfo(account_tz)
        except Exception:
            return ZoneInfo(str(DEFAULT_TIMEZONE))
    return ZoneInfo(str(DEFAULT_TIMEZONE))


def to_account_local_time(utc_timestamp: datetime, tz: ZoneInfo) -> datetime:
    """Convert a canonical stored timestamp into the account's local clock.

    Stored timestamps are timezone-aware UTC (ingestion contract). A naive
    datetime can still reach this layer from legacy rows or direct ORM use;
    those are explicitly treated as UTC instead of silently assuming the
    server's local timezone (datetime.astimezone default behavior).
    """
    if utc_timestamp.tzinfo is None:
        utc_timestamp = utc_timestamp.replace(tzinfo=STORAGE_TIMEZONE)
    return utc_timestamp.astimezone(tz)


class MarketSessionClassifier:
    """Classifies trade timestamps into standard global market sessions.

    Session boundaries are evaluated against the account's source timezone
    (the broker clock local to the account). Stored trade timestamps are
    canonical UTC; they are converted to the account timezone before the
    same local-market windows are applied:
      - Asian:      00:00 - 08:00 local  (Tokyo, Sydney, Hong Kong)
      - London:     08:00 - 13:00 local  (London Morning / Frankfurt)
      - New York:   13:00 - 21:00 local  (US Regular & Overlap)
      - Overlap/Late: 21:00 - 24:00 local (NY Close / Pacific Roll)
    IANA timezone names drive DST-aware conversion; an invalid/unknown
    timezone falls back to UTC, matching the day-of-week/calendar engines.

    `classify_session` accepts either a naive datetime (interpreted as the
    account's local clock, e.g. already-converted values) or a timezone-
    aware datetime in any timezone (converted via its own offset).
    """

    @staticmethod
    def classify_session(local_time: datetime) -> str:
        hour = local_time.hour
        if 0 <= hour < 8:
            return "Asian"
        elif 8 <= hour < 13:
            return "London"
        elif 13 <= hour < 21:
            return "New York"
        else:
            return "Overlap / Late"
