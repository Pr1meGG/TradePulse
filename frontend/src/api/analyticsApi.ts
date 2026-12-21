import { apiClient } from './client';
import type {
  BreakdownItem,
  CalendarDayStats,
  DistributionBin,
  EquityPoint,
  KPIHUDMetrics,
} from '../types/analytics';
import type { APIResponse } from '../types/common';

export interface AnalyticsFilterParams {
  account_id: string;
  start_date?: string;
  end_date?: string;
  symbol?: string;
  trade_type?: string;
}

export const analyticsApi = {
  async getSummary(params: AnalyticsFilterParams | string): Promise<KPIHUDMetrics> {
    const p = typeof params === 'string' ? { account_id: params } : params;
    const res = await apiClient.get<APIResponse<KPIHUDMetrics>>('/analytics/summary', {
      params: p,
    });
    if (!res.data.data) throw new Error('Failed to fetch KPI summary');
    return res.data.data;
  },

  async getEquityCurve(params: AnalyticsFilterParams | string): Promise<EquityPoint[]> {
    const p = typeof params === 'string' ? { account_id: params } : params;
    const res = await apiClient.get<APIResponse<EquityPoint[]>>('/analytics/equity-curve', {
      params: p,
    });
    return res.data.data || [];
  },

  async getCalendar(
    accountId: string,
    year?: number,
    month?: number
  ): Promise<CalendarDayStats[]> {
    const res = await apiClient.get<APIResponse<CalendarDayStats[]>>('/analytics/calendar', {
      params: {
        account_id: accountId,
        year,
        month,
      },
    });
    return res.data.data || [];
  },

  async getBreakdowns(
    accountId: string,
    dimension: 'symbol' | 'direction' | 'day_of_week' | 'session' | 'duration',
    startDate?: string,
    endDate?: string
  ): Promise<BreakdownItem[]> {
    const res = await apiClient.get<APIResponse<BreakdownItem[]>>('/analytics/breakdowns', {
      params: {
        account_id: accountId,
        dimension,
        start_date: startDate,
        end_date: endDate,
      },
    });
    return res.data.data || [];
  },

  async getDistribution(accountId: string, numBins = 20): Promise<DistributionBin[]> {
    const res = await apiClient.get<APIResponse<DistributionBin[]>>('/analytics/distribution', {
      params: {
        account_id: accountId,
        num_bins: numBins,
      },
    });
    return res.data.data || [];
  },
};
