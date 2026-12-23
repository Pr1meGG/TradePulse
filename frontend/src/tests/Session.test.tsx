import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import type { Session } from '../api/authApi';
import { LoginSection } from '../components/session/LoginSection';
import { SessionGate } from '../components/session/SessionGate';
import { Header } from '../components/layout/Header';

const PRIVATE: Session = { mode: 'private', signed_in: false, login_id: null, max_upload_bytes: 4194304 };
const original = apiClient.defaults.adapter;
let answer: (config: InternalAxiosRequestConfig) => [number, unknown];
let calls: InternalAxiosRequestConfig[];

beforeEach(() => {
  calls = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
  apiClient.defaults.adapter = async (config) => {
    calls.push(config);
    const [status, body] = answer(config);
    const response = { data: body, status, statusText: '', headers: {}, config };
    if (status >= 400) throw Object.assign(new Error(`HTTP ${status}`), { response, config });
    return response;
  };
});
afterEach(() => {
  apiClient.defaults.adapter = original;
});

const ok = (data: unknown): [number, unknown] => [200, { success: true, data }];
const refuse = (status: number, code: string, message: string): [number, unknown] => [
  status,
  { success: false, error: { code, message } },
];

function open(children = <p>The journal</p>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionGate>{children}</SessionGate>
    </QueryClientProvider>
  );
  return client;
}

function fillSignIn() {
  fireEvent.change(screen.getByLabelText('Login ID'), { target: { value: ' trader ' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'made up words' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('SessionGate', () => {
  it('opens the journal at once where there is no login', async () => {
    answer = () => ok({ ...PRIVATE, mode: 'local', signed_in: true });
    open();
    expect(await screen.findByText('The journal')).toBeInTheDocument();
  });

  it('shows the journal only after a correct sign-in', async () => {
    answer = ({ url }) =>
      url === '/auth/login' ? ok({ ...PRIVATE, signed_in: true, login_id: 'trader' }) : ok(PRIVATE);
    open();
    await screen.findByRole('heading', { name: 'Sign in to TradePulse' });
    expect(screen.queryByText('The journal')).not.toBeInTheDocument();
    fillSignIn();
    expect(await screen.findByText('The journal')).toBeInTheDocument();
    expect(JSON.parse(calls[1].data)).toEqual({ login_id: 'trader', password: 'made up words' });
  });

  it('says why a sign-in failed and clears the password', async () => {
    answer = ({ url }) =>
      url === '/auth/login' ? refuse(401, 'SIGN_IN_FAILED', 'The login ID or password is wrong.') : ok(PRIVATE);
    open();
    await screen.findByLabelText('Login ID');
    fillSignIn();
    expect(await screen.findByRole('alert')).toHaveTextContent('The login ID or password is wrong.');
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });

  it('hides the journal and forgets its data when the session ends', async () => {
    answer = ({ url }) =>
      url === '/auth/session'
        ? ok({ ...PRIVATE, signed_in: true, login_id: 'trader' })
        : refuse(401, 'SIGN_IN_REQUIRED', 'Sign in to continue.');
    const client = open();
    await screen.findByText('The journal');
    client.setQueryData(['trades'], ['kept']);
    await apiClient.get('/trades').catch(() => {});
    expect(await screen.findByText(/You were signed out/)).toBeInTheDocument();
    expect(screen.queryByText('The journal')).not.toBeInTheDocument();
    expect(client.getQueryData(['trades'])).toBeUndefined();
  });

  it('offers another try when the server does not answer', async () => {
    answer = () => refuse(500, 'X', 'down');
    open();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    answer = () => ok({ ...PRIVATE, mode: 'local', signed_in: true });
    fireEvent.click(retry);
    expect(await screen.findByText('The journal')).toBeInTheDocument();
  });

  it('marks the demo in the header', async () => {
    answer = ({ url }) => (url === '/auth/session' ? ok({ ...PRIVATE, mode: 'demo', signed_in: true }) : ok(null));
    open(<Header activeDestination="dashboard" onNavigate={() => {}} />);
    expect(await screen.findByText('Demo')).toBeInTheDocument();
  });
});

describe('LoginSection', () => {
  const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('checks the new password twice, then changes it', async () => {
    answer = () => ok({ ...PRIVATE, signed_in: true, login_id: 'trader' });
    open(<LoginSection />);
    await screen.findByText('Signed in as trader');
    type('Current password', 'old made up words');
    type('New password', 'new made up words');
    type('New password again', 'something different');
    fireEvent.submit(screen.getByRole('form', { name: 'Change password' }));
    expect(screen.getByRole('alert')).toHaveTextContent('different');
    expect(calls).toHaveLength(1);

    type('New password again', 'new made up words');
    fireEvent.submit(screen.getByRole('form', { name: 'Change password' }));
    await waitFor(() => expect(screen.getByLabelText('Current password')).toHaveValue(''));
    expect(calls[1].url).toBe('/auth/password');
  });

  it('signs out', async () => {
    answer = () => ok({ ...PRIVATE, signed_in: true, login_id: 'trader' });
    open(<LoginSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in to TradePulse' })).toBeInTheDocument();
  });
});
