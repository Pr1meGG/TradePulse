export interface APIResponse<T> {
  success: boolean;
  data: T | null;
  error: APIError | null;
  meta: APIMeta;
}

export interface APIError {
  code: string;
  message: string;
  details?: Array<{ field?: string; issue: string }>;
}

export interface APIMeta {
  request_id?: string;
  timestamp: string;
  path?: string;
  method?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}
