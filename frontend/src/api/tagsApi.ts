import { apiClient } from './client';
import type { APIResponse } from '../types/common';
import type { Tag } from '../types/trade';

export interface TagCreate {
  account_id: string;
  name: string;
  color?: string;
  kind?: Tag['kind'];
  words?: string | null;
}

export interface TagUpdate {
  name?: string;
  color?: string;
  kind?: Tag['kind'];
  words?: string | null;
}

export const tagsApi = {
  async getTags(accountId: string): Promise<Tag[]> {
    const res = await apiClient.get<APIResponse<Tag[]>>('/tags', {
      params: { account_id: accountId },
    });
    return res.data.data || [];
  },

  async createTag(
    accountIdOrData: string | TagCreate,
    tagData?: Omit<TagCreate, 'account_id'>
  ): Promise<Tag> {
    const payload: TagCreate =
      typeof accountIdOrData === 'string'
        ? { account_id: accountIdOrData, ...tagData, name: tagData?.name || '' }
        : accountIdOrData;
    const res = await apiClient.post<APIResponse<Tag>>('/tags', payload);
    if (!res.data.data) throw new Error('Failed to create tag');
    return res.data.data;
  },

  async updateTag(tagId: string, data: TagUpdate, accountId: string): Promise<Tag> {
    const res = await apiClient.patch<APIResponse<Tag>>(`/tags/${tagId}`, data, {
      params: { account_id: accountId },
    });
    if (!res.data.data) throw new Error('Failed to update tag');
    return res.data.data;
  },

  async addToTrades(tagId: string, tradeIds: string[], accountId: string): Promise<number> {
    const res = await apiClient.post<APIResponse<{ added: number }>>(
      `/tags/${tagId}/trades`,
      { trade_ids: tradeIds },
      { params: { account_id: accountId } }
    );
    return res.data.data?.added ?? 0;
  },

  async deleteTag(tagId: string, accountId: string): Promise<void> {
    await apiClient.delete<APIResponse<{ deleted: boolean }>>(`/tags/${tagId}`, {
      params: { account_id: accountId },
    });
  },
};

