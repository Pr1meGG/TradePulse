from collections import defaultdict
from datetime import datetime

import numpy as np

from app.analytics.breakdowns import _resolve_tz
from app.analytics.sessions import to_account_local_time
from app.core.trade_integrity import sanitize_trade_for_analytics
from app.models.trade import Trade
from app.schemas.analytics import CalendarDayStats, DistributionBin, EquityPoint


class TimeSeriesEngine:
    """Computes time series curves, equity curves, calendar grids, and P&L distributions."""

    @staticmethod
    def calculate_equity_curve(
        trades: list[Trade],
        starting_balance: float | None = None,
    ) -> list[EquityPoint]:
        """Calculates equity curve chronologically by trade close time."""
        if not trades:
            return []

        # Sort trades chronologically by close_time
        sorted_trades = sorted(
            (sanitize_trade_for_analytics(t) for t in trades),
            key=lambda t: t.close_time,
        )

        points: list[EquityPoint] = []
        cumulative_pnl = 0.0
        peak_pnl = 0.0

        for idx, t in enumerate(sorted_trades, start=1):
            pnl = float(t.net_pnl)
            cumulative_pnl += pnl

            if cumulative_pnl > peak_pnl:
                peak_pnl = cumulative_pnl

            drawdown = round(cumulative_pnl - peak_pnl, 2)
            balance = (
                round(starting_balance + cumulative_pnl, 2)
                if starting_balance is not None
                else None
            )

            points.append(
                EquityPoint(
                    index=idx,
                    timestamp=t.close_time.isoformat(),
                    ticket=t.ticket,
                    symbol=t.symbol,
                    trade_pnl=round(pnl, 2),
                    cumulative_pnl=round(cumulative_pnl, 2),
                    balance=balance,
                    peak_cumulative_pnl=round(peak_pnl, 2),
                    drawdown=drawdown,
                )
            )

        return points

    @staticmethod
    def calculate_calendar(
        trades: list[Trade],
        year: int | None = None,
        month: int | None = None,
        account_tz: str = "UTC",
    ) -> list[CalendarDayStats]:
        """Calculates daily P&L and win/loss counts for a target calendar month in account timezone."""
        tz = _resolve_tz(account_tz)

        daily_trades: dict[str, list[Trade]] = defaultdict(list)

        for t in trades:
            local_time = to_account_local_time(t.close_time, tz)
            if year is not None and local_time.year != year:
                continue
            if month is not None and local_time.month != month:
                continue

            date_str = local_time.strftime("%Y-%m-%d")
            daily_trades[date_str].append(t)

        results: list[CalendarDayStats] = []
        for date_str, tr_list in daily_trades.items():
            dt = datetime.strptime(date_str, "%Y-%m-%d")
            pnls = [float(x.net_pnl) for x in tr_list]
            total_net = round(sum(pnls), 2)
            wins = sum(1 for p in pnls if p > 0)
            losses = sum(1 for p in pnls if p < 0)

            if total_net > 0:
                status = "PROFIT"
            elif total_net < 0:
                status = "LOSS"
            elif wins == 0 and losses == 0:
                status = "BREAKEVEN"
            else:
                status = "BREAKEVEN"

            results.append(
                CalendarDayStats(
                    date=date_str,
                    day_of_week=dt.weekday(),
                    total_trades=len(tr_list),
                    winning_trades=wins,
                    losing_trades=losses,
                    net_pnl=total_net,
                    status=status,
                )
            )

        results.sort(key=lambda x: x.date)
        return results

    @staticmethod
    def calculate_distribution(trades: list[Trade], num_bins: int = 20) -> list[DistributionBin]:
        """Computes trade P&L frequency distribution histogram bins."""
        if not trades:
            return []

        pnls = [float(t.net_pnl) for t in trades]
        min_pnl = min(pnls)
        max_pnl = max(pnls)

        if min_pnl == max_pnl:
            return [
                DistributionBin(
                    bin_min=min_pnl,
                    bin_max=max_pnl,
                    count=len(pnls),
                    label=f"${min_pnl:.2f}",
                    is_positive=min_pnl >= 0,
                )
            ]

        try:
            counts, bin_edges = np.histogram(pnls, bins=num_bins)
        except ValueError:  # Huge amounts a few paise apart leave no room between bins.
            counts, bin_edges = np.histogram(pnls, bins=1)
        bins: list[DistributionBin] = []

        for i in range(len(counts)):
            b_min = round(float(bin_edges[i]), 2)
            b_max = round(float(bin_edges[i + 1]), 2)
            is_pos = ((b_min + b_max) / 2) >= 0

            bins.append(
                DistributionBin(
                    bin_min=b_min,
                    bin_max=b_max,
                    count=int(counts[i]),
                    label=f"${b_min:.0f} to ${b_max:.0f}",
                    is_positive=is_pos,
                )
            )

        return bins
