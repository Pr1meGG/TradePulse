from app.analytics.breakdowns import BreakdownEngine
from app.analytics.kpi import CalculatedKPIs, KPICalculator
from app.analytics.time_series import TimeSeriesEngine
from app.core.trade_integrity import EXIT_RESULTS, sanitize_trade_for_analytics
from app.models.trade import Trade
from app.schemas.analytics import (
    BreakdownItem,
    CalendarDayStats,
    DistributionBin,
    EquityPoint,
    KPIHUDResponse,
)


class AnalyticsEngine:
    """Master financial analytics engine orchestrating all deterministic analytics calculations."""

    @staticmethod
    def compute_kpis(
        trades: list[Trade],
        starting_balance: float | None = None,
        total_capital_added: float = 0.0,
        total_deposits: float = 0.0,
        total_withdrawals: float = 0.0,
        manual_trade_count: int = 0,
        strategies: list[str] | None = None,
    ) -> KPIHUDResponse:
        sanitized_trades = [sanitize_trade_for_analytics(t) for t in trades]
        sorted_trades = sorted(sanitized_trades, key=lambda t: t.close_time)
        pnls = [float(t.net_pnl) for t in sorted_trades]
        durations = [t.duration_seconds for t in sorted_trades if t.duration_seconds is not None]

        kpis: CalculatedKPIs = KPICalculator.calculate(
            pnl_series=pnls,
            duration_series=durations if durations else None,
            starting_balance=starting_balance,
            total_capital_added=total_capital_added,
        )

        result_breakdown = {
            "WIN": 0,
            "LOSS": 0,
            "TRAILING_SL": 0,
            "BREAKEVEN": 0,
            "TP": 0,
            "SL": 0,
            "MANUAL_CLOSE": 0,
            "UNCLASSIFIED": 0,
        }
        exit_result_counts = {
            "TP": 0,
            "SL": 0,
            "TRAILING_SL": 0,
            "MANUAL_CLOSE": 0,
            "UNCLASSIFIED": 0,
        }
        trailing_sl_count = 0
        for t in sanitized_trades:
            if t.result and t.result.strip():
                res_upper = t.result.strip().upper()
                result_breakdown[res_upper] = result_breakdown.get(res_upper, 0) + 1
                if res_upper in EXIT_RESULTS:
                    exit_result_counts[res_upper] += 1
                    if res_upper == "TRAILING_SL":
                        trailing_sl_count += 1
                else:
                    exit_result_counts["UNCLASSIFIED"] += 1
            else:
                result_breakdown["UNCLASSIFIED"] = result_breakdown.get("UNCLASSIFIED", 0) + 1
                exit_result_counts["UNCLASSIFIED"] += 1

        return KPIHUDResponse(
            total_trades=kpis.total_trades,
            winning_trades=kpis.winning_trades,
            losing_trades=kpis.losing_trades,
            breakeven_trades=kpis.breakeven_trades,
            trailing_sl_trades=trailing_sl_count,
            win_rate=kpis.win_rate,
            loss_rate=kpis.loss_rate,
            gross_profit=kpis.gross_profit,
            gross_loss=kpis.gross_loss,
            net_pnl=kpis.net_pnl,
            profit_factor=kpis.profit_factor,
            avg_win=kpis.avg_win,
            avg_loss=kpis.avg_loss,
            win_loss_ratio=kpis.win_loss_ratio,
            expectancy=kpis.expectancy,
            max_drawdown=kpis.max_drawdown,
            max_drawdown_percentage=kpis.max_drawdown_percentage,
            max_win_streak=kpis.max_win_streak,
            max_loss_streak=kpis.max_loss_streak,
            current_streak=kpis.current_streak,
            best_trade=kpis.best_trade,
            worst_trade=kpis.worst_trade,
            avg_duration_seconds=kpis.avg_duration_seconds,
            starting_balance=kpis.starting_balance,
            total_capital_added=total_capital_added,
            total_deposits=total_deposits,
            total_withdrawals=total_withdrawals,
            current_equity=kpis.current_equity,
            total_return_percentage=kpis.total_return_percentage,
            result_breakdown=result_breakdown,
            exit_result_counts=exit_result_counts,
            manual_trade_count=manual_trade_count,
            strategies=list(strategies) if strategies is not None else [],
        )

    @staticmethod
    def compute_equity_curve(
        trades: list[Trade],
        starting_balance: float | None = None,
    ) -> list[EquityPoint]:
        return TimeSeriesEngine.calculate_equity_curve(trades, starting_balance)

    @staticmethod
    def compute_calendar(
        trades: list[Trade],
        year: int | None = None,
        month: int | None = None,
        account_tz: str = "UTC",
    ) -> list[CalendarDayStats]:
        return TimeSeriesEngine.calculate_calendar(trades, year, month, account_tz)

    @staticmethod
    def compute_breakdowns(
        trades: list[Trade],
        dimension: str = "symbol",
        account_tz: str = "UTC",
    ) -> list[BreakdownItem]:
        return BreakdownEngine.calculate_breakdowns(trades, dimension, account_tz)

    @staticmethod
    def compute_distribution(
        trades: list[Trade],
        num_bins: int = 20,
    ) -> list[DistributionBin]:
        return TimeSeriesEngine.calculate_distribution(trades, num_bins)
