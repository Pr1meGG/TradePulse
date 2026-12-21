from dataclasses import dataclass


@dataclass
class CalculatedKPIs:
    total_trades: int
    winning_trades: int
    losing_trades: int
    breakeven_trades: int
    win_rate: float
    loss_rate: float
    gross_profit: float
    gross_loss: float
    net_pnl: float
    profit_factor: float | None
    avg_win: float
    avg_loss: float
    win_loss_ratio: float | None
    expectancy: float
    max_drawdown: float
    max_drawdown_percentage: float | None
    max_win_streak: int
    max_loss_streak: int
    current_streak: int
    best_trade: float
    worst_trade: float
    avg_duration_seconds: float
    starting_balance: float | None
    current_equity: float | None
    total_return_percentage: float | None


class KPICalculator:
    """Pure mathematical calculator for financial trading KPIs."""

    @staticmethod
    def calculate(
        pnl_series: list[float],
        duration_series: list[int] | None = None,
        starting_balance: float | None = None,
        total_capital_added: float = 0.0,
    ) -> CalculatedKPIs:
        if not pnl_series:
            initial_equity = None
            if starting_balance is not None:
                initial_equity = round(starting_balance + total_capital_added, 2)
            elif total_capital_added != 0.0:
                initial_equity = round(total_capital_added, 2)

            return CalculatedKPIs(
                total_trades=0,
                winning_trades=0,
                losing_trades=0,
                breakeven_trades=0,
                win_rate=0.0,
                loss_rate=0.0,
                gross_profit=0.0,
                gross_loss=0.0,
                net_pnl=0.0,
                profit_factor=None,
                avg_win=0.0,
                avg_loss=0.0,
                win_loss_ratio=None,
                expectancy=0.0,
                max_drawdown=0.0,
                max_drawdown_percentage=None,
                max_win_streak=0,
                max_loss_streak=0,
                current_streak=0,
                best_trade=0.0,
                worst_trade=0.0,
                avg_duration_seconds=0.0,
                starting_balance=starting_balance,
                current_equity=initial_equity,
                total_return_percentage=None,
            )

        n = len(pnl_series)
        wins = [p for p in pnl_series if p > 0]
        losses = [p for p in pnl_series if p < 0]
        breakevens = [p for p in pnl_series if p == 0]

        n_w = len(wins)
        n_l = len(losses)
        n_be = len(breakevens)

        win_rate = round((n_w / n) * 100.0, 4)
        loss_rate = round((n_l / n) * 100.0, 4)

        gross_profit = round(sum(wins), 2)
        gross_loss = round(abs(sum(losses)), 2)
        net_pnl = round(sum(pnl_series), 2)

        profit_factor = (
            round(gross_profit / gross_loss, 6)
            if gross_loss > 0
            else (round(gross_profit, 2) if gross_profit > 0 else None)
        )

        avg_win = round(gross_profit / n_w, 4) if n_w > 0 else 0.0
        avg_loss = round(gross_loss / n_l, 4) if n_l > 0 else 0.0
        win_loss_ratio = round(avg_win / avg_loss, 6) if avg_loss > 0 else None

        expectancy = round((net_pnl / n), 4) if n > 0 else 0.0

        # Drawdown calculation along cumulative curve
        cum_pnl = 0.0
        peak = 0.0
        max_dd = 0.0

        for p in pnl_series:
            cum_pnl += p
            if cum_pnl > peak:
                peak = cum_pnl
            dd = cum_pnl - peak  # negative or 0
            if dd < max_dd:
                max_dd = dd

        max_drawdown = round(max_dd, 2)

        # Streaks
        max_win_streak = 0
        max_loss_streak = 0
        cur_win_streak = 0
        cur_loss_streak = 0

        for p in pnl_series:
            if p > 0:
                cur_win_streak += 1
                cur_loss_streak = 0
                if cur_win_streak > max_win_streak:
                    max_win_streak = cur_win_streak
            elif p < 0:
                cur_loss_streak += 1
                cur_win_streak = 0
                if cur_loss_streak > max_loss_streak:
                    max_loss_streak = cur_loss_streak
            else:
                cur_win_streak = 0
                cur_loss_streak = 0

        # Current streak from last element
        current_streak = 0
        if pnl_series:
            last = pnl_series[-1]
            if last > 0:
                for p in reversed(pnl_series):
                    if p > 0:
                        current_streak += 1
                    else:
                        break
            elif last < 0:
                for p in reversed(pnl_series):
                    if p < 0:
                        current_streak -= 1
                    else:
                        break

        best_trade = round(max(pnl_series), 2)
        worst_trade = round(min(pnl_series), 2)

        avg_duration = 0.0
        if duration_series:
            avg_duration = round(sum(duration_series) / len(duration_series), 1)

        current_equity = None
        total_return_percentage = None
        max_drawdown_percentage = None

        if starting_balance is not None and starting_balance > 0:
            current_equity = round(starting_balance + total_capital_added + net_pnl, 2)
            total_return_percentage = round((net_pnl / starting_balance) * 100.0, 2)
            if peak + starting_balance > 0:
                max_drawdown_percentage = round(
                    (abs(max_dd) / (peak + starting_balance)) * 100.0, 2
                )
        elif total_capital_added != 0.0:
            current_equity = round(total_capital_added + net_pnl, 2)

        return CalculatedKPIs(
            total_trades=n,
            winning_trades=n_w,
            losing_trades=n_l,
            breakeven_trades=n_be,
            win_rate=win_rate,
            loss_rate=loss_rate,
            gross_profit=gross_profit,
            gross_loss=gross_loss,
            net_pnl=net_pnl,
            profit_factor=profit_factor,
            avg_win=avg_win,
            avg_loss=avg_loss,
            win_loss_ratio=win_loss_ratio,
            expectancy=expectancy,
            max_drawdown=max_drawdown,
            max_drawdown_percentage=max_drawdown_percentage,
            max_win_streak=max_win_streak,
            max_loss_streak=max_loss_streak,
            current_streak=current_streak,
            best_trade=best_trade,
            worst_trade=worst_trade,
            avg_duration_seconds=avg_duration,
            starting_balance=starting_balance,
            current_equity=current_equity,
            total_return_percentage=total_return_percentage,
        )
