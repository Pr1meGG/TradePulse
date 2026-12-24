import axios, { type AxiosError } from 'axios';
import type { APIResponse } from '../types/common';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

let onSignedOut: (() => void) | null = null;

/** Called when the server says the session has ended. Set by SessionGate. */
export function setOnSignedOut(handler: (() => void) | null): void {
  onSignedOut = handler;
}

apiClient.interceptors.request.use((config) => {
  // Add client-side request correlation ID if not present
  if (!config.headers['X-Request-ID']) {
    config.headers['X-Request-ID'] = `req_${Math.random().toString(36).substring(2, 11)}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error: AxiosError<APIResponse<unknown>>) => {
    // Blob downloads (CSV export) get JSON error bodies as a Blob; decode them so
    // the error code and message reach the caller like any other request.
    const raw: unknown = error.response?.data;
    if (error.response && raw instanceof Blob && raw.type.includes('json')) {
      try {
        error.response.data = JSON.parse(await raw.text());
      } catch {
        // Leave the body as-is; the generic message below still applies.
      }
    }
    const errorData = error.response?.data;
    const message = errorData?.error?.message || error.message || 'An unexpected error occurred';
    console.error(`[API Error] ${error.config?.url}:`, message, errorData?.error?.details);
    // A wrong password at sign-in is not a lost session.
    const isSignIn = error.config?.url?.endsWith('/auth/login');
    if (errorData?.error?.code === 'SIGN_IN_REQUIRED' && !isSignIn) onSignedOut?.();
    return Promise.reject(error);
  }
);
