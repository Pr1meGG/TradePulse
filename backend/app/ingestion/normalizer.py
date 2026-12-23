import math
import re
from collections.abc import Iterable
from datetime import UTC, datetime
from typing import Any
from zoneinfo import ZoneInfo

import dateutil.parser

_YEAR_FIRST = re.compile(r"(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?!\d)")
_YEAR_LAST = re.compile(r"(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)")


def _plain_digits(text: str) -> str:
    """Turn 1,234.56 and 1.234,56 and 1,00,000 into digits Python reads."""
    if "," in text and "." in text:
        decimal = max(text.rfind(","), text.rfind("."))
        return re.sub("[.,]", "", text[:decimal]) + "." + text[decimal + 1 :]
    if "," in text:
        if re.fullmatch(r"[+-]?\d{1,3}(,\d{2,3})*,\d{3}", text):
            return text.replace(",", "")
        return text.replace(",", ".")  # 12,50. Two commas fail to parse, as they should.
    if text.count(".") > 1 and re.fullmatch(r"[+-]?\d{1,3}(\.\d{3})+", text):
        return text.replace(".", "")
    return text


class ValueNormalizer:
    """Normalizes raw string/number values from spreadsheets and CSVs into typed domain values."""

    @staticmethod
    def parse_datetime(
        raw_val: Any, source_tz_str: str = "UTC", day_first: bool = True
    ) -> datetime | None:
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

        # A leading date in digits, then the time if there is one.
        text = " ".join(str(raw_val).split())
        if match := _YEAR_FIRST.match(text):
            year, month, day = match[1], match[2], match[3]
        elif match := _YEAR_LAST.match(text):
            day, month, year = match[1], match[2], match[3]
            if not day_first:
                day, month = month, day
            year = year if len(year) == 4 else f"20{year}"
        else:
            match = None
        try:
            if match:
                text = f"{year}-{int(month):02d}-{int(day):02d}{text[match.end() :]}"
            # Two different defaults show whether the text itself names the whole date.
            found = [
                dateutil.parser.parse(text, default=datetime(*blank))
                for blank in ((2000, 1, 1), (2001, 2, 2))
            ]
            if found[0] != found[1] or not 1990 <= found[0].year <= 2100:
                return None
            dt = found[0]
            return (dt if dt.tzinfo else dt.replace(tzinfo=target_tz)).astimezone(UTC)
        except (ValueError, OverflowError):
            return None

    @staticmethod
    def day_comes_first(values: Iterable[Any]) -> tuple[bool, str | None]:
        """Decide once per file whether 05/06/2025 is 5 June, with a warning when unsure."""
        seen: set[str] = set()
        for value in values:
            if isinstance(value, str) and (match := _YEAR_LAST.match(value.strip())):
                first, second = int(match[1]), int(match[2])
                seen.add("day" if first > 12 else "month" if second > 12 else "either")
        if {"day", "month"} <= seen:
            return True, "The dates in this file mix two orders. They were read as day/month/year."
        if "month" in seen:
            return False, None
        if seen == {"either"}:
            return True, "Dates such as 05/06/2025 were read as day/month/year. Check them below."
        return True, None

    @staticmethod
    def read_number(raw_val: Any) -> float | None:
        """A number as people and brokers write it. None when blank, ValueError when unreadable."""
        if raw_val is None or isinstance(raw_val, str) and not raw_val.strip():
            return None
        if isinstance(raw_val, bool):
            raise ValueError("not a number")
        if isinstance(raw_val, (int, float)):
            number = float(raw_val)
        else:
            text = re.sub(
                r"\s|[$€£₹']|\b(?:INR|USD|Rs)\b\.?", "", str(raw_val), flags=re.IGNORECASE
            )
            text = text.replace("\u2212", "-").replace("\u2013", "-")
            negative = False
            if match := re.fullmatch(r"\((.+)\)|(.+)-", text):
                text, negative = match[1] or match[2], True
            number = float(_plain_digits(text))
            if negative:
                number = -abs(number)
        if not math.isfinite(number):
            raise ValueError("not a finite number")
        return number

    @staticmethod
    def parse_optional_float(raw_val: Any) -> float | None:
        try:
            return ValueNormalizer.read_number(raw_val)
        except ValueError:
            return None

    @staticmethod
    def parse_float(raw_val: Any, default: float = 0.0) -> float:
        number = ValueNormalizer.parse_optional_float(raw_val)
        return default if number is None else number

    @staticmethod
    def parse_trade_type(raw_val: Any) -> str | None:
        """BUY or SELL, or None for anything else, such as a pending order or a deposit."""
        words = str(raw_val or "").strip().lower().split()
        if not words or {"limit", "stop"} & set(words):
            return None
        return {
            "buy": "BUY",
            "long": "BUY",
            "b": "BUY",
            "sell": "SELL",
            "short": "SELL",
            "s": "SELL",
        }.get(words[0])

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
