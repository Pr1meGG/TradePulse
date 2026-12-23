import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../../api/authApi';
import { setOnSignedOut } from '../../api/client';
import { extractApiErrorMessage } from '../journal/manualTradeHelpers';
import { BrandMark } from '../layout/BrandMark';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Notice';
import { endSession, SESSION_KEY } from './useSession';

/** Shows the journal, or the sign-in form when this server needs a login. */
export function SessionGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [hasExpired, setHasExpired] = useState(false);
  const { data: session, isError, isFetching, refetch } = useQuery({
    queryKey: SESSION_KEY,
    queryFn: authApi.getSession,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  useEffect(() => {
    setOnSignedOut(() => {
      setHasExpired(true);
      endSession(queryClient);
    });
    return () => setOnSignedOut(null);
  }, [queryClient]);

  const isPrivate = session?.mode === 'private';
  useEffect(() => {
    if (!isPrivate) return;
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.append(robots);
    return () => robots.remove();
  }, [isPrivate]);

  if (session?.signed_in) return children;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      {session ? (
        <SignInForm hasExpired={hasExpired} onSignedIn={() => setHasExpired(false)} />
      ) : isError ? (
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-semibold text-ink">TradePulse did not open</h1>
          <p className="mb-5 mt-1.5 text-sm text-muted">The server did not answer. Your trades are safe.</p>
          <Button variant="primary" isLoading={isFetching} onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div role="status" aria-label="Opening TradePulse">
          <BrandMark />
        </div>
      )}
    </main>
  );
}

function SignInForm({ hasExpired, onSignedIn }: { hasExpired: boolean; onSignedIn: () => void }) {
  const queryClient = useQueryClient();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');

  const signIn = useMutation({
    mutationFn: () => authApi.signIn(loginId.trim(), password),
    onSuccess: (session) => {
      onSignedIn();
      queryClient.setQueryData(SESSION_KEY, session);
    },
    onError: () => setPassword(''),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!signIn.isPending) signIn.mutate();
  };

  return (
    <div className="card enter-rise w-full max-w-sm rounded-xl bg-surface p-6 sm:p-7">
      <BrandMark />
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink">Sign in to TradePulse</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        {hasExpired ? 'You were signed out. Sign in to carry on.' : 'This journal is private.'}
      </p>
      <form onSubmit={submit} className="space-y-4">
        {signIn.isError && (
          <Notice tone="loss" role="alert">
            {extractApiErrorMessage(signIn.error, 'Sign-in did not work. Try again.')}
          </Notice>
        )}
        <Field label="Login ID">
          <input
            type="text"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={64}
            value={loginId}
            onChange={(event) => setLoginId(event.target.value)}
            className="field"
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="field"
          />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" isLoading={signIn.isPending}>
          Sign in
        </Button>
      </form>
    </div>
  );
}
