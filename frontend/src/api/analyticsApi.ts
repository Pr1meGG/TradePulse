import { apiClient } from './client';
import type {
  BreakdownDimension,
  BreakdownItem,
  CalendarDayStats,
  DistributionBin,
  EquityPoint,
  HabitReport,
  KPIHUDMetrics,
} from '../types/analytics';
import type { APIResponse } from '../types/common';
import type { TradeFilterParams } from './filterParams';

/** Every figure takes the filters the ledger takes. Leave them out for the whole book. */
export const analyticsApi = {
  async getSummary(accountId: string, filters?: TradeFilterParams): Promise<KPIHUDMetrics> {
    const res = await apiClient.get<APIResponse<KPIHUDMetrics>>('/analytics/summary', {
      params: { account_id: accountId, ...filters },
    });
    if (!res.data.data) throw new Error('Failed to fetch KPI summary');
    return res.data.data;
  },

  async getEquityCurve(accountId: string, filters?: TradeFilterParams): Promise<EquityPoint[]> {
    const res = await apiClient.get<APIResponse<EquityPoint[]>>('/analytics/equity-curve', {
      params: { account_id: accountId, ...filters },
    });
    return res.data.data || [];
  },

  async getCalendar(
    accountId: string,
    year?: number,
    month?: number,
    filters?: TradeFilterParams
  ): Promise<CalendarDayStats[]> {
    const res = await apiClient.get<APIResponse<CalendarDayStats[]>>('/analytics/calendar', {
      params: { account_id: accountId, year, month, ...filters },
    });
    return res.data.data || [];
  },

  async getBreakdowns(
    accountId: string,
    dimension: BreakdownDimension,
    filters?: TradeFilterParams
  ): Promise<BreakdownItem[]> {
    const res = await apiClient.get<APIResponse<BreakdownItem[]>>('/analytics/breakdowns', {
      params: { account_id: accountId, dimension, ...filters },
    });
    return res.data.data || [];
  },

  async getHabits(accountId: string, filters?: TradeFilterParams): Promise<HabitReport> {
    const res = await apiClient.get<APIResponse<HabitReport>>('/analytics/habits', {
      params: { account_id: accountId, ...filters },
    });
    if (!res.data.data) throw new Error('Failed to load habits');
    return res.data.data;
  },

  async getDistribution(
    accountId: string,
    numBins = 20,
    filters?: TradeFilterParams
  ): Promise<DistributionBin[]> {
    const res = await apiClient.get<APIResponse<DistributionBin[]>>('/analytics/distribution', {
      params: { account_id: accountId, num_bins: numBins, ...filters },
    });
    return res.data.data || [];
  },
};
