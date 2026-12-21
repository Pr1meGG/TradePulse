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

export interface Trade {
  id: string;
  account_id: string;
  import_batch_id: string | null;
  ticket: string;
  source: 'IMPORT' | 'MANUAL' | 'COINDCX';
  result: 'WIN' | 'LOSS' | 'TRAILING_SL' | null;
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
  date: string;
  result: 'WIN' | 'LOSS' | 'TRAILING_SL';
  net_pnl: number;
  logic?: string | null;
  symbol?: string | null;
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
  account_id: string;
  start_date?: string;
  end_date?: string;
  symbol?: string;
  trade_type?: 'BUY' | 'SELL';
  outcome?: 'WIN' | 'LOSS' | 'BREAKEVEN';
  tag_id?: string;
  search?: string;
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
  result?: 'WIN' | 'LOSS' | 'TRAILING_SL';
  net_pnl?: number;
  symbol?: string | null;
}
