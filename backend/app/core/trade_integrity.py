from decimal import Decimal, InvalidOperation
from types import SimpleNamespace
from typing import Any

from sqlalchemy import and_, func, not_

LEGACY_CUSTOM_JOURNAL_SYMBOL = "MANUAL_JOURNAL"
LEGACY_CUSTOM_JOURNAL_TICKET_PREFIX = "JRNL_"

EXIT_RESULTS = frozenset({"TP", "SL", "TRAILING_SL", "MANUAL_CLOSE"})

TRADE_DECIMAL_BOUNDS: dict[str, tuple[int, int]] = {
    "quantity": (12, 4),
    "open_price": (15, 5),
    "stop_loss": (15, 5),
    "take_profit": (15, 5),
    "close_price": (15, 5),
    "commission": (12, 2),
    "taxes": (12, 2),
    "swap": (12, 2),
    "gross_pnl": (15, 2),
    "net_pnl": (15, 2),
    "pnl_percentage": (10, 4),
    "pips": (10, 2),
}

PLACEHOLDER_TRADE_FIELDS = (
    "symbol",
    "trade_type",
    "quantity",
    "open_time",
    "open_price",
    "stop_loss",
    "take_profit",
    "close_price",
    "duration_seconds",
    "commission",
    "taxes",
    "swap",
    "gross_pnl",
)


def _escape_like_literal(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def is_legacy_custom_journal_placeholder(
    *,
    symbol: str | None,
    ticket: str | None,
    source: str | None = None,
    quantity: float | None = None,
    open_price: float | None = None,
    close_price: float | None = None,
) -> bool:
    """Identify imported legacy custom journal placeholder rows without numeric heuristics."""
    del quantity, open_price, close_price
    if source is None or source.strip().upper() != "IMPORT":
        return False
    if not symbol or symbol.strip().upper() != LEGACY_CUSTOM_JOURNAL_SYMBOL:
        return False
    return bool(ticket and ticket.startswith(LEGACY_CUSTOM_JOURNAL_TICKET_PREFIX))


def not_legacy_placeholder_filter(trade_model: Any):
    """NULL-safe SQL predicate that excludes imported legacy custom journal placeholder rows."""
    escaped_prefix = _escape_like_literal(LEGACY_CUSTOM_JOURNAL_TICKET_PREFIX)
    is_placeholder = and_(
        trade_model.source.is_not(None),
        func.upper(func.trim(trade_model.source)) == "IMPORT",
        trade_model.symbol.is_not(None),
        func.upper(func.trim(trade_model.symbol)) == LEGACY_CUSTOM_JOURNAL_SYMBOL,
        trade_model.ticket.is_not(None),
        trade_model.ticket.like(f"{escaped_prefix}%", escape="\\"),
        func.substr(trade_model.ticket, 1, len(LEGACY_CUSTOM_JOURNAL_TICKET_PREFIX))
        == LEGACY_CUSTOM_JOURNAL_TICKET_PREFIX,
    )
    return not_(is_placeholder)


def sanitize_trade_for_analytics(trade: Any) -> Any:
    """Return a non-mutating view with fabricated custom journal fields nulled."""
    if not is_legacy_custom_journal_placeholder(
        symbol=getattr(trade, "symbol", None),
        ticket=getattr(trade, "ticket", None),
        source=getattr(trade, "source", None),
    ):
        return trade
    return SimpleNamespace(
        id=getattr(trade, "id", None),
        account_id=getattr(trade, "account_id", None),
        ticket=getattr(trade, "ticket", None),
        source=getattr(trade, "source", None),
        result=getattr(trade, "result", None),
        strategy=getattr(trade, "strategy", None),
        is_progress_eligible=getattr(trade, "is_progress_eligible", False),
        is_demo=getattr(trade, "is_demo", False),
        symbol=None,
        trade_type=None,
        quantity=None,
        open_time=None,
        open_price=None,
        stop_loss=None,
        take_profit=None,
        close_time=getattr(trade, "close_time", None),
        close_price=None,
        duration_seconds=None,
        commission=None,
        taxes=None,
        swap=None,
        gross_pnl=None,
        net_pnl=getattr(trade, "net_pnl", 0.0),
    )


def normalize_strategy(value: str | None) -> str | None:
    """Trim strategy string; blank/whitespace-only becomes None."""
    if value is None:
        return None
    trimmed = value.strip()
    return trimmed if trimmed else None


def dedupe_strategies(values: list[str | None]) -> list[str]:
    """Return trimmed, case-insensitively deduplicated strategies sorted by name."""
    seen: dict[str, str] = {}
    for raw in values:
        cleaned = normalize_strategy(raw)
        if not cleaned:
            continue
        key = cleaned.casefold()
        if key not in seen:
            seen[key] = cleaned
    return sorted(seen.values(), key=lambda s: s.casefold())


def validate_decimal_number(
    value: object,
    *,
    max_decimals: int,
    field_name: str,
    positive_only: bool = False,
    max_precision: int | None = None,
) -> float:
    """Validate finite numeric value bounded by trade DB precision (rejects bool/NaN/Inf)."""
    if isinstance(value, bool):
        raise ValueError(f"{field_name} must be a valid number")
    try:
        dec = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValueError(f"{field_name} must be a valid number") from exc
    if not dec.is_finite():
        raise ValueError(f"{field_name} must be finite")
    if positive_only and dec <= 0:
        raise ValueError(f"{field_name} must be greater than 0")

    if max_precision is None and field_name in TRADE_DECIMAL_BOUNDS:
        bound_precision, bound_scale = TRADE_DECIMAL_BOUNDS[field_name]
        max_int_digits = bound_precision - bound_scale
        effective_max_decimals = min(max_decimals, bound_scale)
    else:
        bound_precision = max_precision
        bound_scale = max_decimals
        max_int_digits = (max_precision - max_decimals) if max_precision is not None else None
        effective_max_decimals = max_decimals

    if max_int_digits is not None:
        limit = Decimal(10) ** max_int_digits
        if abs(dec) >= limit:
            raise ValueError(
                f"{field_name} must fit within NUMERIC({bound_precision}, {bound_scale})"
            )

    if dec == 0:
        decimals = 0
    else:
        _, digits, exponent = dec.as_tuple()
        if isinstance(exponent, int) and exponent < 0:
            trailing_zeros = 0
            for d in reversed(digits):
                if d == 0 and trailing_zeros < -exponent:
                    trailing_zeros += 1
                else:
                    break
            decimals = -exponent - trailing_zeros
        else:
            decimals = 0

    if decimals > effective_max_decimals:
        raise ValueError(
            f"{field_name} must have at most {effective_max_decimals} decimal places"
        )
    return float(dec)
