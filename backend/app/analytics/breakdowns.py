from collections import defaultdict
from zoneinfo import ZoneInfo

from app.analytics.kpi import KPICalculator
from app.analytics.sessions import (
    MarketSessionClassifier,
    resolve_account_timezone,
    to_account_local_time,
)
from app.models.trade import Trade
from app.schemas.analytics import BreakdownItem

_DAY_NAMES = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)


def _resolve_tz(account_tz: str | None) -> ZoneInfo:
    """Resolve an account's source_timezone (invalid/None -> UTC fallback)."""
    return resolve_account_timezone(account_tz)


class BreakdownEngine:
    """Calculates multi-dimensional performance breakdowns."""

    @staticmethod
    def calculate_breakdowns(
        trades: list[Trade],
        dimension: str,
        account_tz: str = "UTC",
    ) -> list[BreakdownItem]:
        if not trades:
            return []

        tz = _resolve_tz(account_tz)
        grouped: dict[str, list[Trade]] = defaultdict(list)

        for t in trades:
            key = ""
            if dimension == "symbol":
                key = t.symbol.upper() if t.symbol else "UNSPECIFIED"
            elif dimension == "direction":
                key = t.trade_type.upper() if t.trade_type else "MANUAL"
            elif dimension == "result":
                if t.result:
                    key = t.result.upper()
                else:
                    key = "WIN" if float(t.net_pnl) > 0 else ("LOSS" if float(t.net_pnl) < 0 else "BREAKEVEN")
            elif dimension == "day_of_week":
                # Trading weekday per the account's source timezone (the
                # broker clock), keeping the calendar engine consistent.
                local_time = to_account_local_time(t.close_time, tz)
                key = _DAY_NAMES[local_time.weekday()]
            elif dimension == "session":
                # Classify in the account's source timezone: stored open_time
                # is canonical UTC, converted to the broker/local clock.
                if t.open_time:
                    key = MarketSessionClassifier.classify_session(
                        to_account_local_time(t.open_time, tz)
                    )
                else:
                    key = "UNSPECIFIED"
            elif dimension == "duration":
                secs = t.duration_seconds
                if secs is None:
                    key = "N/A (Manual)"
                elif secs < 300:
                    key = "< 5 min (Scalp)"
                elif secs < 1800:
                    key = "5 - 30 min"
                elif secs < 7200:
                    key = "30m - 2h (Intraday)"
                elif secs < 28800:
                    key = "2h - 8h (Session)"
                else:
                    key = "> 8h (Swing)"
            else:
                key = t.symbol.upper() if t.symbol else "UNSPECIFIED"

            grouped[key].append(t)

        results: list[BreakdownItem] = []
        for key, group_trades in grouped.items():
            pnls = [float(tr.net_pnl) for tr in group_trades]
            kpis = KPICalculator.calculate(pnls)

            results.append(
                BreakdownItem(
                    key=key,
                    label=key,
                    total_trades=kpis.total_trades,
                    winning_trades=kpis.winning_trades,
                    losing_trades=kpis.losing_trades,
                    win_rate=kpis.win_rate,
                    net_pnl=kpis.net_pnl,
                    gross_profit=kpis.gross_profit,
                    gross_loss=kpis.gross_loss,
                    profit_factor=kpis.profit_factor,
                    avg_trade=round(kpis.net_pnl / kpis.total_trades, 2)
                    if kpis.total_trades > 0
                    else 0.0,
                )
            )

        # Sort results by total_trades or net_pnl descending
        results.sort(key=lambda x: abs(x.net_pnl), reverse=True)
        return results
