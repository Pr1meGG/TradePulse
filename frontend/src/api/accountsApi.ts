import { apiClient } from './client';
import type { Account, AccountCreate, AccountUpdate } from '../types/account';
import type { APIResponse } from '../types/common';
import type { CapitalEvent, CapitalEventCreate } from '../types/trade';

export const accountsApi = {
  async getAccounts(includeInactive = false): Promise<Account[]> {
    const res = await apiClient.get<APIResponse<Account[]>>('/accounts', {
      params: { include_inactive: includeInactive },
    });
    return res.data.data || [];
  },

  async getAccount(id: string): Promise<Account> {
    const res = await apiClient.get<APIResponse<Account>>(`/accounts/${id}`);
    if (!res.data.data) throw new Error('Account not found');
    return res.data.data;
  },

  async createAccount(data: AccountCreate): Promise<Account> {
    const res = await apiClient.post<APIResponse<Account>>('/accounts', data);
    if (!res.data.data) throw new Error('Failed to create account');
    return res.data.data;
  },

  async updateAccount(id: string, data: AccountUpdate): Promise<Account> {
    const res = await apiClient.patch<APIResponse<Account>>(`/accounts/${id}`, data);
    if (!res.data.data) throw new Error('Failed to update account');
    return res.data.data;
  },

  async deleteAccount(id: string): Promise<void> {
    await apiClient.delete<APIResponse<{ deleted: boolean }>>(`/accounts/${id}`);
  },

  async getCapitalEvents(accountId: string): Promise<CapitalEvent[]> {
    const res = await apiClient.get<APIResponse<CapitalEvent[]>>(`/accounts/${accountId}/capital-events`);
    return res.data.data || [];
  },

  async createCapitalEvent(accountId: string, data: CapitalEventCreate): Promise<CapitalEvent> {
    const res = await apiClient.post<APIResponse<CapitalEvent>>(`/accounts/${accountId}/capital-events`, data);
    if (!res.data.data) throw new Error('Failed to create capital event');
    return res.data.data;
  },

  async deleteCapitalEvent(eventId: string, accountId: string): Promise<void> {
    await apiClient.delete<APIResponse<{ deleted: boolean }>>(`/capital-events/${eventId}`, {
      params: { account_id: accountId },
    });
  },
};

