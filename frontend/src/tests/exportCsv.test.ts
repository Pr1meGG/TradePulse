import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { tradesApi } from '../api/tradesApi';

afterEach(() => vi.restoreAllMocks());

it('asks for every match, and marks the file as UTF-8 for Excel', async () => {
  const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: 'ID,Note\n1,₹' });
  const file = await tradesApi.exportCsv({ account_id: 'a', search: 'radar', page: 3, page_size: 25 });
  const params = get.mock.calls[0][1]!.params as Record<string, unknown>;
  expect(params).toMatchObject({ account_id: 'a', search: 'radar', sort_by: 'close_time' });
  expect(params.page).toBeUndefined();
  expect(params.page_size).toBeUndefined();
  const bytes = await new Promise<ArrayBuffer>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.readAsArrayBuffer(file);
  });
  expect([...new Uint8Array(bytes).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
});
