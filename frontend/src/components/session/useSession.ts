import { type QueryClient, useQuery } from '@tanstack/react-query';
import type { Session } from '../../api/authApi';

export const SESSION_KEY = ['session'];

/** What SessionGate loaded. It never asks the server itself. */
export function useSession(): Session | undefined {
  return useQuery<Session>({ queryKey: SESSION_KEY, enabled: false }).data;
}

/** The demo shows made-up trades and the server refuses every change. */
export function useIsReadOnly(): boolean {
  return useSession()?.mode === 'demo';
}

/** Forget everything that was loaded and show the sign-in form. */
export function endSession(queryClient: QueryClient) {
  const session = queryClient.getQueryData<Session>(SESSION_KEY);
  if (session) queryClient.setQueryData(SESSION_KEY, { ...session, signed_in: false, login_id: null });
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] });
}
