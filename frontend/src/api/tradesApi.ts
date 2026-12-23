import { apiClient } from './client';
import type { APIResponse } from '../types/common';
import { buildFilterParams, type TradeFilterParams } from './filterParams';
import type {
  ManualTradeCreate,
  Trade,
  TradeAnnotationUpdate,
  TradeFilterState,
  TradeUpdate,
} from '../types/trade';

export interface TradeQueryParams extends TradeFilterParams {
  account_id: string;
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

/**
 * Build the canonical query params shared by GET /trades and GET /trades/export
 * so list rows and downloaded CSV match the same account, filters, and sort.
 */
export function buildTradeQueryParams(
  params: Partial<TradeFilterState> & { account_id: string }
): TradeQueryParams {
  return {
    account_id: params.account_id.trim(),
    page: params.page && params.page >= 1 ? Math.floor(params.page) : 1,
    page_size: params.page_size && params.page_size >= 1 ? Math.floor(params.page_size) : 50,
    sort_by: params.sort_by?.trim() || 'close_time',
    sort_order: params.sort_order === 'asc' ? 'asc' : 'desc',
    ...buildFilterParams(params),
    ...(params.exclude_demo !== undefined && { exclude_demo: params.exclude_demo }),
  };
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

  /** Every trade that matches the filters, in the ledger's order. Leaving the page out asks for all. */
  async exportCsv(
    params: Partial<TradeFilterState> & { account_id: string },
    signal?: AbortSignal
  ): Promise<Blob> {
    const res = await apiClient.get('/trades/export', {
      params: { ...buildTradeQueryParams(params), page: undefined, page_size: undefined },
      responseType: 'blob',
      signal,
    });
    // Excel reads a CSV as UTF-8 only when it opens with this mark.
    return new Blob(['\ufeff', res.data], { type: 'text/csv;charset=utf-8' });
  },
};
