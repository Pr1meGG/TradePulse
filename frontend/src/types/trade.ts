export interface Tag {
  id: string;
  account_id?: string;
  name: string;
  color: string;
}

export interface TradeAnnotation {
  notes: string | null;
  mistake_category: string | null;
  rating: number | null;
  updated_at: string;
}

export type ExitResult = 'TP' | 'SL' | 'TRAILING_SL' | 'MANUAL_CLOSE';
export type ResultFilterValue = ExitResult | 'UNCLASSIFIED';
export type ManualResult = ExitResult | 'WIN' | 'LOSS';

export interface Trade {
  id: string;
  account_id: string;
  import_batch_id: string | null;
  ticket: string;
  source: 'IMPORT' | 'MANUAL' | 'COINDCX';
  result: ManualResult | null;
  strategy?: string | null;
  is_progress_eligible?: boolean;
  is_demo?: boolean;
  symbol: string | null;
  trade_type: 'BUY' | 'SELL' | null;
  quantity: number | null;
  open_time: string | null;
  open_price: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  close_time: string;
  close_price: number | null;
  duration_seconds: number | null;
  commission: number | null;
  taxes: number | null;
  swap: number | null;
  gross_pnl: number | null;
  net_pnl: number;
  pnl_percentage: number | null;
  pips: number | null;
  created_at: string;
  updated_at: string;
  tags: Tag[];
  annotation: TradeAnnotation | null;
}

export interface ManualTradeCreate {
  account_id: string;
  symbol: string;
  trade_type: 'BUY' | 'SELL';
  quantity: number;
  net_pnl: number;
  strategy: string;
  result: ExitResult;
}

export interface CapitalEvent {
  id: string;
  account_id: string;
  event_type: 'DEPOSIT' | 'WITHDRAWAL';
  amount: number;
  event_date: string;
  notes?: string | null;
  created_at: string;
}

export interface CapitalEventCreate {
  event_type: 'DEPOSIT' | 'WITHDRAWAL';
  amount: number;
  event_date: string;
  notes?: string | null;
}

export interface TradeFilterState {
  outcome?: 'WIN' | 'LOSS' | 'BREAKEVEN';
  account_id: string;
  start_date?: string;
  end_date?: string;
  symbol?: string;
  trade_type?: 'BUY' | 'SELL';
  result?: ResultFilterValue;
  strategy?: string;
  tag_id?: string;
  search?: string;
  exclude_demo?: boolean;
  page: number;
  page_size: number;
  sort_by: string;
  sort_order: 'asc' | 'desc';
}

export interface TradeAnnotationUpdate {
  notes?: string | null;
  mistake_category?: string | null;
  rating?: number | null;
  tag_ids?: string[];
}

export interface TradeUpdate {
  close_time?: string;
  date?: string;
  result?: ManualResult;
  net_pnl?: number;
  symbol?: string | null;
  trade_type?: 'BUY' | 'SELL' | null;
  quantity?: number | null;
  strategy?: string | null;
}
