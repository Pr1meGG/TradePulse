export interface KPIHUDMetrics {
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  breakeven_trades: number;
  trailing_sl_trades?: number;
  win_rate: number;
  loss_rate: number;
  gross_profit: number;
  gross_loss: number;
  net_pnl: number;
  profit_factor: number | null;
  avg_win: number;
  avg_loss: number;
  win_loss_ratio: number | null;
  expectancy: number;
  max_drawdown: number;
  max_drawdown_percentage: number | null;
  max_win_streak: number;
  max_loss_streak: number;
  current_streak: number;
  best_trade: number;
  worst_trade: number;
  avg_duration_seconds: number;
  starting_balance: number | null;
  total_capital_added?: number;
  total_deposits?: number;
  total_withdrawals?: number;
  current_equity: number | null;
  total_return_percentage: number | null;
  result_breakdown?: Record<string, number>;
  exit_result_counts?: Record<string, number>;
  manual_trade_count?: number;
  strategies?: string[];
  // Aliases for compatibility
  initial_balance?: number | null;
  current_balance?: number | null;
  total_return_pct?: number | null;
}

export type AnalyticsSummary = KPIHUDMetrics;

export interface EquityPoint {
  index: number;
  timestamp: string;
  ticket: string;
  symbol: string | null;
  trade_pnl: number;
  cumulative_pnl: number;
  balance: number | null;
  peak_cumulative_pnl: number;
  drawdown: number;
}

export interface CalendarDayStats {
  date: string; // YYYY-MM-DD
  day_of_week: number; // 0-6 or 1-7
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  net_pnl: number;
  status: 'PROFIT' | 'LOSS' | 'BREAKEVEN' | 'INACTIVE';
}

export interface BreakdownItem {
  key: string;
  label: string;
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate: number;
  net_pnl: number;
  gross_profit: number;
  gross_loss: number;
  profit_factor: number | null;
  avg_trade: number;
}

export type BreakdownDimension =
  | 'symbol'
  | 'direction'
  | 'day_of_week'
  | 'session'
  | 'duration'
  | 'result'
  | 'strategy';

export type ExitResultKey = 'TP' | 'SL' | 'TRAILING_SL' | 'MANUAL_CLOSE' | 'UNCLASSIFIED';

export interface DistributionBin {
  bin_min: number;
  bin_max: number;
  count: number;
  label: string;
  is_positive: boolean;
}

export interface HabitMention {
  trade_id: string;
  close_time: string;
  net_pnl: number;
  note: string;
}

export interface HabitItem {
  tag_id: string;
  name: string;
  color: string;
  words: string | null;
  trade_count: number;
  net_pnl: number;
  win_rate: number | null;
  average_pnl: number | null;
  /** Places of its trades in HabitReport.points. */
  positions: number[];
  mentions: HabitMention[];
}

export interface HabitReport {
  net_pnl: number;
  points: Array<{ close_time: string; pnl: number }>;
  habits: HabitItem[];
}
