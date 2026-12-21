import { apiClient } from './client';
import type { APIResponse } from '../types/common';
import type {
  ManualTradeCreate,
  Trade,
  TradeAnnotationUpdate,
  TradeFilterState,
  TradeUpdate,
} from '../types/trade';

export interface TradesListResult {
  trades: Trade[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export const tradesApi = {
  async getTrades(params: Partial<TradeFilterState> & { account_id: string }): Promise<TradesListResult> {
    const res = await apiClient.get<APIResponse<Trade[]>>('/trades', {
      params,
    });
    return {
      trades: res.data.data || [],
      totalCount: (res.data.meta as { total_count?: number })?.total_count ?? (res.data.data?.length || 0),
      page: params.page || 1,
      pageSize: params.page_size || 50,
    };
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

  async exportCsv(params: Partial<TradeFilterState> & { account_id: string }): Promise<Blob> {
    const res = await apiClient.get('/trades/export', {
      params,
      responseType: 'blob',
    });
    return res.data;
  },
};

