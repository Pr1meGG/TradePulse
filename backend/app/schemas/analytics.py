from datetime import datetime

from pydantic import BaseModel, Field


class KPIHUDResponse(BaseModel):
    total_trades: int
    winning_trades: int
    losing_trades: int
    breakeven_trades: int
    trailing_sl_trades: int = 0
    win_rate: float = Field(..., description="Win rate percentage (0-100)")
    loss_rate: float = Field(..., description="Loss rate percentage (0-100)")
    gross_profit: float
    gross_loss: float
    net_pnl: float
    profit_factor: float | None = None
    avg_win: float
    avg_loss: float
    win_loss_ratio: float | None = None
    expectancy: float = Field(..., description="Expectancy in currency units per trade")
    max_drawdown: float
    max_drawdown_percentage: float | None = Field(
        None, description="Max drawdown percentage. Requires initial_balance."
    )
    max_win_streak: int
    max_loss_streak: int
    current_streak: int
    best_trade: float
    worst_trade: float
    avg_duration_seconds: float = 0.0
    starting_balance: float | None = Field(
        None, description="Configured account starting balance, if present"
    )
    total_capital_added: float = 0.0
    total_deposits: float = 0.0
    total_withdrawals: float = 0.0
    current_equity: float | None = Field(
        None, description="Current balance (initial + capital added + cum PnL). Null if no initial balance."
    )
    total_return_percentage: float | None = Field(
        None, description="Total return percentage. Null if no initial balance."
    )
    result_breakdown: dict[str, int] = Field(default_factory=dict)
    exit_result_counts: dict[str, int] = Field(default_factory=dict)
    manual_trade_count: int = 0
    strategies: list[str] = Field(default_factory=list)


class EquityPoint(BaseModel):
    index: int
    timestamp: str
    ticket: str
    symbol: str | None = None
    trade_pnl: float
    cumulative_pnl: float
    balance: float | None = None
    peak_cumulative_pnl: float
    drawdown: float


# Alias for backward compatibility
EquityPointResponse = EquityPoint


class CalendarDayStats(BaseModel):
    date: str  # YYYY-MM-DD
    day_of_week: int
    total_trades: int
    winning_trades: int
    losing_trades: int
    net_pnl: float
    status: str  # PROFIT, LOSS, BREAKEVEN, INACTIVE


# Alias for backward compatibility
CalendarDayResponse = CalendarDayStats


class BreakdownItem(BaseModel):
    key: str
    label: str
    total_trades: int
    winning_trades: int
    losing_trades: int
    win_rate: float
    net_pnl: float
    gross_profit: float
    gross_loss: float
    profit_factor: float | None = None
    avg_trade: float


# Alias for backward compatibility
BreakdownResponse = BreakdownItem


class DistributionBin(BaseModel):
    bin_min: float
    bin_max: float
    count: int
    label: str
    is_positive: bool


# Alias for backward compatibility
DistributionResponse = DistributionBin


class HabitMention(BaseModel):
    """A trade whose note names the habit but does not carry its tag."""

    trade_id: str
    close_time: datetime
    net_pnl: float
    note: str


class HabitItem(BaseModel):
    tag_id: str
    name: str
    color: str
    words: str | None = None
    trade_count: int
    net_pnl: float
    win_rate: float | None = None
    average_pnl: float | None = None
    positions: list[int]  # Places of its trades in HabitReport.points
    mentions: list[HabitMention]


class HabitPoint(BaseModel):
    close_time: datetime
    pnl: float


class HabitReport(BaseModel):
    net_pnl: float
    points: list[HabitPoint]
    habits: list[HabitItem]
