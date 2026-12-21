import { apiClient } from './client';
import type { APIResponse } from '../types/common';
import type {
  ImportBatch,
  ImportCommitResponse,
  ImportPreviewResponse,
} from '../types/import';

export const importsApi = {
  async previewImport(accountId: string, file: File): Promise<ImportPreviewResponse> {
    const formData = new FormData();
    formData.append('account_id', accountId);
    formData.append('file', file);

    const res = await apiClient.post<APIResponse<ImportPreviewResponse>>(
      '/imports/preview',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    if (!res.data.data) throw new Error('Failed to generate import preview');
    return res.data.data;
  },

  async commitImport(batchId: string, accountId: string): Promise<ImportCommitResponse> {
    const res = await apiClient.post<APIResponse<ImportCommitResponse>>(
      `/imports/${batchId}/commit`,
      null,
      {
        params: { account_id: accountId },
      }
    );
    if (!res.data.data) throw new Error('Failed to commit import');
    return res.data.data;
  },

  async getImportBatches(accountId: string, page = 1, pageSize = 20): Promise<ImportBatch[]> {
    const res = await apiClient.get<APIResponse<ImportBatch[]>>('/imports', {
      params: { account_id: accountId, page, page_size: pageSize },
    });
    return res.data.data || [];
  },

  async getImportBatch(batchId: string, accountId: string): Promise<ImportBatch> {
    const res = await apiClient.get<APIResponse<ImportBatch>>(`/imports/${batchId}`, {
      params: { account_id: accountId },
    });
    if (!res.data.data) throw new Error('Import batch not found');
    return res.data.data;
  },

  async deleteImportBatch(
    batchId: string,
    accountId: string
  ): Promise<{ deleted: boolean; batch_id: string; deleted_trades_count: number }> {
    const res = await apiClient.delete<
      APIResponse<{ deleted: boolean; batch_id: string; deleted_trades_count: number }>
    >(`/imports/${batchId}`, {
      params: { account_id: accountId },
    });
    if (!res.data.data) throw new Error('Failed to delete import batch');
    return res.data.data;
  },
};
