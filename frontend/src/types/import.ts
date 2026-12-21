export interface RawRecordPreview {
  row_number: number;
  ticket: string;
  symbol: string;
  trade_type: string;
  quantity: number;
  open_time: string;
  close_time: string;
  net_pnl: number;
  is_valid: boolean;
  validation_errors: string[];
}

export interface ImportPreviewResponse {
  batch_id: string;
  filename: string;
  parser_type: string;
  total_rows: number;
  valid_rows: number;
  duplicate_rows: number;
  invalid_rows: number;
  preview_trades: RawRecordPreview[];
  warnings: string[];
  sample_errors: Array<{ row: number; error: string }>;
}

export interface ImportCommitResponse {
  batch_id: string;
  imported_count: number;
  skipped_duplicate_count: number;
  failed_count: number;
  status: 'COMMITTED' | 'FAILED';
  committed_at: string;
}

export interface ImportBatch {
  id: string;
  account_id: string;
  filename: string;
  file_hash: string;
  parser_type: string;
  total_rows: number;
  valid_rows: number;
  duplicate_rows: number;
  invalid_rows: number;
  status: 'PREVIEW' | 'COMMITTED' | 'FAILED';
  created_at: string;
  committed_at: string | null;
}
