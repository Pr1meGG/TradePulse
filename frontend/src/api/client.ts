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
  (error: AxiosError<APIResponse<unknown>>) => {
    const errorData = error.response?.data;
    const message = errorData?.error?.message || error.message || 'An unexpected error occurred';
    console.error(`[API Error] ${error.config?.url}:`, message, errorData?.error?.details);
    if (errorData?.error?.code === 'SIGN_IN_REQUIRED') onSignedOut?.();
    return Promise.reject(error);
  }
);
