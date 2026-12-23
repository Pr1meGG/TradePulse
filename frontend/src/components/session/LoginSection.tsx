import { type FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { authApi } from '../../api/authApi';
import { useToastStore } from '../../stores/useToastStore';
import { extractApiErrorMessage } from '../journal/manualTradeHelpers';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Notice';
import { endSession, useSession } from './useSession';

const EMPTY = { current: '', next: '', again: '' };
const FIELDS = [
  ['current', 'Current password', 'current-password', undefined],
  ['next', 'New password', 'new-password', 'At least 12 characters. A few unrelated words work well.'],
  ['again', 'New password again', 'new-password', undefined],
] as const;

export function LoginSection() {
  const session = useSession();
  const queryClient = useQueryClient();
  const addToast = useToastStore((state) => state.addToast);
  const [form, setForm] = useState(EMPTY);
  const [problem, setProblem] = useState<string | null>(null);

  const signOut = useMutation({
    mutationFn: authApi.signOut,
    onSuccess: () => endSession(queryClient),
    onError: (error) =>
      addToast({
        title: 'Not signed out',
        description: extractApiErrorMessage(error, 'Try again.'),
        type: 'error',
      }),
  });

  const change = useMutation({
    mutationFn: () => authApi.changePassword(form.current, form.next),
    onSuccess: () => {
      setForm(EMPTY);
      addToast({
        title: 'Password changed',
        description: 'Every other device was signed out.',
        type: 'success',
      });
    },
    onError: (error) => setProblem(extractApiErrorMessage(error, 'The password was not changed.')),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (change.isPending) return;
    if (form.next !== form.again) {
      setProblem('The two new passwords are different.');
      return;
    }
    setProblem(null);
    change.mutate();
  };

  return (
    <Card className="panel panel-hug">
      <CardHeader
        title="Login"
        subtitle={session?.login_id ? `Signed in as ${session.login_id}` : undefined}
        action={
          <Button
            isLoading={signOut.isPending}
            onClick={() => signOut.mutate()}
            leftIcon={<LogOut className="size-4" aria-hidden="true" />}
          >
            Sign out
          </Button>
        }
      />
      <div className="panel-body max-w-md p-1">
        <form onSubmit={submit} className="space-y-4" aria-label="Change password">
          <input type="text" autoComplete="username" value={session?.login_id ?? ''} readOnly hidden />
          {problem && (
            <Notice tone="loss" role="alert">
              {problem}
            </Notice>
          )}
          {FIELDS.map(([key, label, autoComplete, hint]) => (
            <Field key={key} label={label} hint={hint}>
              <input
                type="password"
                required
                autoComplete={autoComplete}
                minLength={key === 'current' ? undefined : 12}
                maxLength={128}
                value={form[key]}
                onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                className="field"
              />
            </Field>
          ))}
          <Button type="submit" variant="primary" isLoading={change.isPending}>
            Change password
          </Button>
        </form>
      </div>
    </Card>
  );
}
