import type { APIResponse } from '../types/common';
import { apiClient } from './client';

export interface Session {
  /** local: this computer. private: behind a login. demo: made-up trades, nothing is saved. */
  mode: 'local' | 'private' | 'demo';
  signed_in: boolean;
  login_id: string | null;
  max_upload_bytes: number;
}

export const authApi = {
  getSession: async () => (await apiClient.get<APIResponse<Session>>('/auth/session')).data.data!,
  signIn: async (loginId: string, password: string) =>
    (await apiClient.post<APIResponse<Session>>('/auth/login', { login_id: loginId, password })).data.data!,
  signOut: async () => {
    await apiClient.post('/auth/logout');
  },
  changePassword: async (current: string, next: string) => {
    await apiClient.post('/auth/password', { current_password: current, new_password: next });
  },
};
