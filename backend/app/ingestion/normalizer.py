from datetime import UTC, datetime
from typing import Any
from zoneinfo import ZoneInfo

import dateutil.parser


class ValueNormalizer:
    """Normalizes raw string/number values from spreadsheets and CSVs into typed domain values."""

    @staticmethod
    def parse_datetime(raw_val: Any, source_tz_str: str = "UTC") -> datetime | None:
        if raw_val is None:
            return None

        try:
            target_tz = ZoneInfo(source_tz_str)
        except Exception:
            target_tz = UTC

        # If it's already a Python datetime
        if isinstance(raw_val, datetime):
            if raw_val.tzinfo is None:
                # Interpret naive datetime as source_tz, then convert to UTC
                localized = raw_val.replace(tzinfo=target_tz)
                return localized.astimezone(UTC)
            return raw_val.astimezone(UTC)

        # If string
        str_val = str(raw_val).strip()
        if not str_val:
            return None

        # Replace dots in MT4/MT5 dates like 2025.05.30 14:22:00 -> 2025-05-30 14:22:00
        normalized_str = str_val.replace(".", "-")
        try:
            dt = dateutil.parser.parse(normalized_str)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=target_tz)
            return dt.astimezone(UTC)
        except Exception:
            return None

    @staticmethod
    def parse_optional_float(raw_val: Any) -> float | None:
        if raw_val is None:
            return None
        if isinstance(raw_val, (int, float)):
            return float(raw_val)
        try:
            # Strip currency symbols, commas, spaces
            cleaned = (
                str(raw_val)
                .replace("$", "")
                .replace("€", "")
                .replace("£", "")
                .replace("₹", "")
                .replace(",", "")
                .strip()
            )
            if not cleaned:
                return None
            return float(cleaned)
        except Exception:
            return None

    @staticmethod
    def parse_float(raw_val: Any, default: float = 0.0) -> float:
        if raw_val is None:
            return default
        if isinstance(raw_val, (int, float)):
            return float(raw_val)
        try:
            # Strip currency symbols, commas, spaces
            cleaned = (
                str(raw_val)
                .replace("$", "")
                .replace("€", "")
                .replace("£", "")
                .replace("₹", "")
                .replace(",", "")
                .strip()
            )
            if not cleaned:
                return default
            return float(cleaned)
        except Exception:
            return default

    @staticmethod
    def parse_trade_type(raw_val: Any) -> str:
        if raw_val is None:
            return "BUY"
        cleaned = str(raw_val).strip().upper()
        if "SELL" in cleaned or "SHORT" in cleaned:
            return "SELL"
        return "BUY"

    @staticmethod
    def parse_symbol(raw_val: Any) -> str:
        if raw_val is None:
            return "UNKNOWN"
        cleaned = str(raw_val).strip().upper()
        # Remove common broker suffixes like .pro, .raw, .m, _i
        for suffix in [".PRO", ".RAW", ".M", "_I", ".STD", ".ECN"]:
            if cleaned.endswith(suffix):
                cleaned = cleaned[: -len(suffix)]
        return cleaned or "UNKNOWN"
