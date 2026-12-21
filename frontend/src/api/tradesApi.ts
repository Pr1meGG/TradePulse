import { apiClient } from './client';
import type { APIResponse } from '../types/common';
import type {
  ManualTradeCreate,
  ResultFilterValue,
  Trade,
  TradeAnnotationUpdate,
  TradeFilterState,
  TradeUpdate,
} from '../types/trade';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface TradeQueryParams {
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

export interface TradesListResult {
  trades: Trade[];
  totalCount: number;
  page: number;
  pageSize: number;
}

function normalizeDateParam(value: string | undefined, bound: 'start' | 'end'): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    return bound === 'start' ? `${trimmed}T00:00:00.000Z` : `${trimmed}T23:59:59.999999Z`;
  }
  if (bound === 'end' && /^\d{4}-\d{2}-\d{2}T23:59:59\.999Z$/.test(trimmed)) {
    return `${trimmed.slice(0, 10)}T23:59:59.999999Z`;
  }
  return trimmed;
}

/**
 * Build the canonical query params shared by GET /trades and GET /trades/export
 * so list rows and downloaded CSV match the same account, filters, sort, and page.
 */
export function buildTradeQueryParams(
  params: Partial<TradeFilterState> & { account_id: string }
): TradeQueryParams {
  const query: TradeQueryParams = {
    account_id: params.account_id.trim(),
    page: params.page && params.page >= 1 ? Math.floor(params.page) : 1,
    page_size: params.page_size && params.page_size >= 1 ? Math.floor(params.page_size) : 50,
    sort_by: params.sort_by?.trim() || 'close_time',
    sort_order: params.sort_order === 'asc' ? 'asc' : 'desc',
  };

  const startDate = normalizeDateParam(params.start_date, 'start');
  if (startDate) query.start_date = startDate;

  const endDate = normalizeDateParam(params.end_date, 'end');
  if (endDate) query.end_date = endDate;

  const symbol = params.symbol?.trim().toUpperCase();
  if (symbol) query.symbol = symbol;

  if (params.trade_type === 'BUY' || params.trade_type === 'SELL') {
    query.trade_type = params.trade_type;
  }

  if (params.result) {
    query.result = params.result;
  }

  const strategy = params.strategy?.trim();
  if (strategy) query.strategy = strategy;

  const tagId = params.tag_id?.trim();
  if (tagId) query.tag_id = tagId;

  const search = params.search?.trim();
  if (search) query.search = search;

  if (params.exclude_demo !== undefined) {
    query.exclude_demo = params.exclude_demo;
  }

  return query;
}

export const tradesApi = {
  async getTrades(
    params: Partial<TradeFilterState> & { account_id: string },
    signal?: AbortSignal
  ): Promise<TradesListResult> {
    const queryParams = buildTradeQueryParams(params);
    const res = await apiClient.get<APIResponse<Trade[]>>('/trades', {
      params: queryParams,
      signal,
    });
    const meta = res.data.meta as { total_count?: number; page?: number; page_size?: number } | undefined;
    return {
      trades: res.data.data || [],
      totalCount: meta?.total_count ?? (res.data.data?.length || 0),
      page: meta?.page ?? queryParams.page,
      pageSize: meta?.page_size ?? queryParams.page_size,
    };
  },

  async getStrategies(
    accountId: string,
    excludeDemo?: boolean,
    signal?: AbortSignal
  ): Promise<string[]> {
    const params: { account_id: string; exclude_demo?: boolean } = {
      account_id: accountId,
    };
    if (excludeDemo !== undefined) {
      params.exclude_demo = excludeDemo;
    }
    const res = await apiClient.get<APIResponse<string[]>>('/trades/strategies', {
      params,
      signal,
    });
    return res.data.data || [];
  },

  async getTrade(id: string, accountId?: string): Promise<Trade> {
    const res = await apiClient.get<APIResponse<Trade>>(`/trades/${id}`, {
      params: accountId ? { account_id: accountId } : undefined,
    });
    if (!res.data.data) throw new Error('Trade not found');
    return res.data.data;
  },

  async createManualTrade(data: ManualTradeCreate): Promise<Trade> {
    const res = await apiClient.post<APIResponse<Trade>>('/trades/manual', data);
    if (!res.data.data) throw new Error('Failed to create manual trade');
    return res.data.data;
  },

  async updateTrade(id: string, data: TradeUpdate, accountId: string): Promise<Trade> {
    const res = await apiClient.patch<APIResponse<Trade>>(`/trades/${id}`, data, {
      params: { account_id: accountId },
    });
    if (!res.data.data) throw new Error('Failed to update trade');
    return res.data.data;
  },

  async deleteTrade(id: string, accountId: string): Promise<{ deleted: boolean; trade_id: string }> {
    const res = await apiClient.delete<APIResponse<{ deleted: boolean; trade_id: string }>>(`/trades/${id}`, {
      params: { account_id: accountId },
    });
    if (!res.data.data) throw new Error('Failed to delete trade');
    return res.data.data;
  },

  async updateAnnotation(id: string, data: TradeAnnotationUpdate, accountId: string): Promise<Trade> {
    const res = await apiClient.patch<APIResponse<Trade>>(`/trades/${id}/annotations`, data, {
      params: { account_id: accountId },
    });
    if (!res.data.data) throw new Error('Failed to update annotation');
    return res.data.data;
  },

  async exportCsv(
    params: Partial<TradeFilterState> & { account_id: string },
    signal?: AbortSignal
  ): Promise<Blob> {
    const queryParams = buildTradeQueryParams(params);
    const res = await apiClient.get('/trades/export', {
      params: queryParams,
      responseType: 'blob',
      signal,
    });
    return res.data;
  },
};

