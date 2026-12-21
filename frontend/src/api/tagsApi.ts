import { apiClient } from './client';
import type { APIResponse } from '../types/common';
import type { Tag } from '../types/trade';

export interface TagCreate {
  account_id: string;
  name: string;
  color?: string;
}

export interface TagUpdate {
  name?: string;
  color?: string;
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
    tagData?: { name: string; color?: string }
  ): Promise<Tag> {
    const payload: TagCreate =
      typeof accountIdOrData === 'string'
        ? { account_id: accountIdOrData, name: tagData?.name || '', color: tagData?.color }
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

  async deleteTag(tagId: string, accountId: string): Promise<void> {
    await apiClient.delete<APIResponse<{ deleted: boolean }>>(`/tags/${tagId}`, {
      params: { account_id: accountId },
    });
  },
};

