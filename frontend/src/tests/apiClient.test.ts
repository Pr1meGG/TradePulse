import { afterEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { apiClient, setOnSignedOut } from '../api/client';

function failWith(data: unknown) {
  return (config: InternalAxiosRequestConfig) =>
    Promise.reject(
      new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, {
        data,
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config: { ...config, headers: new AxiosHeaders() },
      })
    );
}

const signInRequired = { success: false, error: { code: 'SIGN_IN_REQUIRED', message: 'Sign in' } };

describe('apiClient error handling', () => {
  afterEach(() => setOnSignedOut(null));
  vi.spyOn(console, 'error').mockImplementation(() => {});

  it('ends the session when a request says sign-in is required', async () => {
    const signedOut = vi.fn();
    setOnSignedOut(signedOut);
    await expect(apiClient.get('/trades', { adapter: failWith(signInRequired) })).rejects.toThrow();
    expect(signedOut).toHaveBeenCalledOnce();
  });

  it('does not treat a wrong password at sign-in as a lost session', async () => {
    const signedOut = vi.fn();
    setOnSignedOut(signedOut);
    await expect(apiClient.post('/auth/login', {}, { adapter: failWith(signInRequired) })).rejects.toThrow();
    expect(signedOut).not.toHaveBeenCalled();
  });

  it('decodes JSON error bodies returned to blob downloads', async () => {
    const signedOut = vi.fn();
    setOnSignedOut(signedOut);
    const body = new Blob([JSON.stringify(signInRequired)], { type: 'application/json' });
    const error = await apiClient
      .get('/trades/export', { responseType: 'blob', adapter: failWith(body) })
      .catch((e: AxiosError<typeof signInRequired>) => e);
    expect((error as AxiosError<typeof signInRequired>).response?.data.error.code).toBe('SIGN_IN_REQUIRED');
    expect(signedOut).toHaveBeenCalledOnce();
  });
});
