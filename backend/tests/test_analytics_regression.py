import pytest

from app.analytics.kpi import KPICalculator
from app.ingestion.mt4_mt5_parser import MT4MT5Parser


def test_pure_kpi_regression_exact_values(synthetic_mt_xlsx: bytes):
    """Verify exact financial calculations against the 135-trade baseline dataset from XLSX."""
    parser = MT4MT5Parser()
    result = parser.parse(synthetic_mt_xlsx, "sanitized_mt_trades.xlsx", "UTC")
    assert result.total_rows == 135
    assert result.valid_rows == 135
    assert result.invalid_rows == 0

    pnls = [c.net_pnl for c in result.candidates]
    durations = [c.duration_seconds for c in result.candidates]

    # Calculate without starting balance
    kpis = KPICalculator.calculate(pnls, durations, starting_balance=None)

    # 1. Trade counts
    assert kpis.total_trades == 135
    assert kpis.winning_trades == 82
    assert kpis.losing_trades == 52
    assert kpis.breakeven_trades == 1

    # 2. Win rate & Loss rate
    assert kpis.win_rate == pytest.approx(60.7407, abs=1e-3)
    assert kpis.loss_rate == pytest.approx(38.5185, abs=1e-3)

    # 3. PnL & Profit Factor
    assert kpis.gross_profit == 409.76
    assert kpis.gross_loss == 308.36
    assert kpis.net_pnl == 101.40
    assert kpis.profit_factor == pytest.approx(1.328836, abs=1e-4)

    # 4. Averages & Expectancy
    assert kpis.avg_win == pytest.approx(409.76 / 82, abs=1e-3)
    assert kpis.avg_loss == pytest.approx(308.36 / 52, abs=1e-3)
    assert kpis.expectancy == pytest.approx(0.7511, abs=1e-3)

    # 5. Drawdown & Streaks
    assert kpis.max_drawdown == -68.86
    assert kpis.max_win_streak == 8
    assert kpis.max_loss_streak == 5
    assert kpis.best_trade == 30.00
    assert kpis.worst_trade == -29.00

    # 6. Nullable Starting Balance Semantics
    assert kpis.starting_balance is None
    assert kpis.current_equity is None
    assert kpis.total_return_percentage is None
    assert kpis.max_drawdown_percentage is None


def test_pure_kpi_regression_csv_exact_values():
    """Verify identical financial calculations when parsing CSV formatted trade history."""
    parser = MT4MT5Parser()
    with open("tests/fixtures/sanitized_mt_trades.csv", "rb") as f:
        content = f.read()

    result = parser.parse(content, "sanitized_mt_trades.csv", "UTC")
    assert result.total_rows == 135
    assert result.valid_rows == 135
    assert result.invalid_rows == 0

    pnls = [c.net_pnl for c in result.candidates]
    kpis = KPICalculator.calculate(pnls)

    assert kpis.total_trades == 135
    assert kpis.winning_trades == 82
    assert kpis.losing_trades == 52
    assert kpis.breakeven_trades == 1
    assert kpis.gross_profit == 409.76
    assert kpis.gross_loss == 308.36
    assert kpis.net_pnl == 101.40
    assert kpis.profit_factor == pytest.approx(1.328836, abs=1e-4)
    assert kpis.max_drawdown == -68.86
    assert kpis.max_win_streak == 8
    assert kpis.max_loss_streak == 5


def test_starting_balance_explicit_configuration(synthetic_mt_xlsx: bytes):
    """Verify that starting balance calculates return % and equity when provided."""
    parser = MT4MT5Parser()
    result = parser.parse(synthetic_mt_xlsx, "sanitized_mt_trades.xlsx", "UTC")
    pnls = [c.net_pnl for c in result.candidates]

    kpis = KPICalculator.calculate(pnls, starting_balance=1000.00)

    assert kpis.starting_balance == 1000.00
    assert kpis.current_equity == 1101.40  # 1000 + 101.40
    assert kpis.total_return_percentage == pytest.approx(10.14, abs=1e-2)
    assert kpis.max_drawdown_percentage is not None


def test_empty_trade_series():
    """Verify that zero trades returns safe zeroed metrics without ZeroDivisionError."""
    kpis = KPICalculator.calculate([])
    assert kpis.total_trades == 0
    assert kpis.winning_trades == 0
    assert kpis.losing_trades == 0
    assert kpis.breakeven_trades == 0
    assert kpis.win_rate == 0.0
    assert kpis.loss_rate == 0.0
    assert kpis.gross_profit == 0.0
    assert kpis.gross_loss == 0.0
    assert kpis.net_pnl == 0.0
    assert kpis.profit_factor is None
    assert kpis.avg_win == 0.0
    assert kpis.avg_loss == 0.0
    assert kpis.win_loss_ratio is None
    assert kpis.expectancy == 0.0
    assert kpis.max_drawdown == 0.0
    assert kpis.max_win_streak == 0
    assert kpis.max_loss_streak == 0


def test_all_winning_trades_series():
    """Verify metrics when all trades are wins."""
    pnls = [10.0, 20.0, 30.0, 15.0]
    kpis = KPICalculator.calculate(pnls)

    assert kpis.total_trades == 4
    assert kpis.winning_trades == 4
    assert kpis.losing_trades == 0
    assert kpis.win_rate == 100.0
    assert kpis.loss_rate == 0.0
    assert kpis.gross_profit == 75.0
    assert kpis.gross_loss == 0.0
    assert kpis.net_pnl == 75.0
    assert kpis.profit_factor == 75.0  # Or None if division by zero avoided
    assert kpis.win_loss_ratio is None
    assert kpis.max_win_streak == 4
    assert kpis.max_loss_streak == 0
    assert kpis.max_drawdown == 0.0


def test_all_losing_trades_series():
    """Verify metrics when all trades are losses."""
    pnls = [-10.0, -20.0, -30.0]
    kpis = KPICalculator.calculate(pnls)

    assert kpis.total_trades == 3
    assert kpis.winning_trades == 0
    assert kpis.losing_trades == 3
    assert kpis.win_rate == 0.0
    assert kpis.loss_rate == 100.0
    assert kpis.gross_profit == 0.0
    assert kpis.gross_loss == 60.0
    assert kpis.net_pnl == -60.0
    assert kpis.profit_factor == 0.0
    assert kpis.max_win_streak == 0
    assert kpis.max_loss_streak == 3
    assert kpis.max_drawdown == -60.0
