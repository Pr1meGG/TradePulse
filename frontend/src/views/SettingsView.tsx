import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { PlatformImportGuide } from '../components/imports/PlatformImportGuide';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { NoAccountState } from '../components/ui/EmptyState';
import { Field } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { Tabs } from '../components/ui/Tabs';
import { useToastStore } from '../stores/useToastStore';
import { BookOpen, FileSpreadsheet, KeyRound, SlidersHorizontal, Tags, Trash2 } from 'lucide-react';
import { START_PANELS, usePreferencesStore } from '../stores/usePreferencesStore';
import { LoginSection } from '../components/session/LoginSection';
import { useSession } from '../components/session/useSession';
import { TagsView } from './TagsView';

const TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST)' },
  { value: 'UTC', label: 'UTC' },
  { value: 'EET', label: 'EET (usual for MT4 and MT5)' },
  { value: 'America/New_York', label: 'America/New York (EST/EDT)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT)' },
];

const SECTIONS = [
  { id: 'book', label: 'This book', hint: 'Name, timezone and plan', icon: BookOpen },
  { id: 'display', label: 'Display', hint: 'Start panel and amounts', icon: SlidersHorizontal },
  { id: 'tags', label: 'Tags', hint: 'Add, rename or remove', icon: Tags },
  { id: 'import', label: 'Import guide', hint: 'Files that can be read', icon: FileSpreadsheet },
  { id: 'delete', label: 'Delete book', hint: 'Remove it for good', icon: Trash2 },
] as const;

const LOGIN_SECTION = { id: 'login', label: 'Login', hint: 'Password and sign out', icon: KeyRound } as const;

const AMOUNT_OPTIONS = [
  { id: 'show', label: 'Show' },
  { id: 'hide', label: 'Hide' },
] as const;

export type SettingsSection = (typeof SECTIONS)[number]['id'] | 'login';

interface SettingsViewProps {
  initialSection?: SettingsSection;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ initialSection = 'book' }) => {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const { startPanel, setStartPanel, hideAmounts, setHideAmounts } = usePreferencesStore();
  const { selectedAccountId, setSelectedAccountId } = useAccountStore();
  const { addToast } = useToastStore();
  const queryClient = useQueryClient();
  const isPrivate = useSession()?.mode === 'private';
  const sections = isPrivate ? [...SECTIONS.slice(0, -1), LOGIN_SECTION, ...SECTIONS.slice(-1)] : SECTIONS;

  const [name, setName] = useState('');
  const [broker, setBroker] = useState('');
  const [plan, setPlan] = useState('');
  const [sourceTimezone, setSourceTimezone] = useState('Asia/Kolkata');
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const { data: account, isLoading } = useQuery({
    queryKey: ['account', selectedAccountId],
    queryFn: () => (selectedAccountId ? accountsApi.getAccount(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  useEffect(() => {
    if (account) {
      setName(account.name);
      setBroker(account.broker || '');
      setPlan(account.plan || '');
      setSourceTimezone(account.source_timezone);
    }
  }, [account]);

  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string;
      broker?: string | null;
      source_timezone?: string;
      plan?: string | null;
    }) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return accountsApi.updateAccount(selectedAccountId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['account', selectedAccountId] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      addToast({
        title: 'Settings saved',
        description: 'Your changes to this book are saved.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Not saved',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!selectedAccountId) throw new Error('No account selected');
      return accountsApi.deleteAccount(selectedAccountId);
    },
    onSuccess: () => {
      setSelectedAccountId(null);
      setIsDeleteModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      addToast({
        title: 'Book deleted',
        description: 'The book and its trades are gone.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Not deleted',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  if (!selectedAccountId) {
    return (
      <div className="page">
        <NoAccountState description="Settings belong to a book. Create one to set its name, broker and timezone." />
        {isPrivate && <LoginSection />}
      </div>
    );
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate({
      name: name.trim(),
      broker: broker.trim() || null,
      source_timezone: sourceTimezone,
      plan: plan.trim() || null,
    });
  };

  return (
    <div className="page">
      <PageHeader title="Settings" />

      <div className="flex min-h-0 min-w-0 flex-col gap-4 md:grid md:grid-cols-[15rem_minmax(0,1fr)] fit:flex-1 fit:grid-rows-[minmax(0,1fr)]">
        <nav
          aria-label="Settings sections"
          className="flex gap-1 overflow-x-auto [scrollbar-width:none] md:flex-col md:overflow-visible"
        >
          {sections.map(({ id, label, hint, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={section === id ? 'true' : undefined}
              onClick={() => setSection(id)}
              className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-left outline-offset-[-2px] transition-colors duration-150 ${
                section === id ? 'bg-accent-soft text-link' : 'text-muted hover:bg-hover hover:text-ink'
              }`}
            >
              <Icon className="size-[1.125rem] shrink-0" aria-hidden="true" />
              <span>
                <span className="block whitespace-nowrap text-sm font-semibold text-ink">{label}</span>
                <span className="hidden text-xs text-muted md:block" aria-hidden="true">
                  {hint}
                </span>
              </span>
            </button>
          ))}
        </nav>

        <div key={section} className="panel enter-rise fit:h-full">
          {section === 'book' && (
            <Card className="panel panel-hug">
              <CardHeader title="This book" />
              <div className="panel-body max-w-3xl p-1">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <Field label="Book name">
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="field" />
            </Field>
            <Field label="Broker / Platform">
              <input
                type="text"
                placeholder="e.g. Manual Book, MT5, Zerodha"
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                className="field"
              />
            </Field>
            <Field label="Display Currency" hint="Amounts are shown in rupees and never converted.">
              <input type="text" readOnly value="INR (₹)" className="field" />
            </Field>
            <Field label="Broker timezone" hint="Decides which day a trade falls on in the calendar.">
              <select value={sourceTimezone} onChange={(e) => setSourceTimezone(e.target.value)} className="field">
                {/* A book made elsewhere can have another one. Keep it on the list. */}
                {!TIMEZONES.some((tz) => tz.value === sourceTimezone) && (
                  <option value={sourceTimezone}>{sourceTimezone}</option>
                )}
                {TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Trading plan" hint="Your rules. They show beside each trade when you rate it.">
            <textarea
              rows={4}
              maxLength={2000}
              placeholder="e.g. Two trades a day. Stop after two losses."
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              className="field py-2"
            />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" isLoading={updateMutation.isPending} disabled={isLoading}>
              {updateMutation.isPending ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </form>
              </div>
            </Card>
          )}

          {section === 'login' && <LoginSection />}

          {section === 'display' && (
            <Card className="panel panel-hug">
              <CardHeader title="Display" subtitle="Saved in this browser" />
              <div className="panel-body max-w-3xl space-y-7 p-1">
                <div>
                  <h3 className="mb-2 text-sm font-medium text-ink">Dashboard opens with</h3>
                  <Tabs
                    label="Dashboard opens with"
                    options={START_PANELS}
                    value={startPanel}
                    onChange={setStartPanel}
                  />
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-medium text-ink">Rupee amounts</h3>
                  <Tabs
                    label="Rupee amounts"
                    options={AMOUNT_OPTIONS}
                    value={hideAmounts ? 'hide' : 'show'}
                    onChange={(id) => setHideAmounts(id === 'hide')}
                  />
                </div>
              </div>
            </Card>
          )}

          {section === 'tags' && <TagsView />}
          {section === 'import' && <PlatformImportGuide />}

          {section === 'delete' && (
            <Card>
              <CardHeader
                title="Delete this book"
                subtitle={`Removes ${account?.name ?? 'the book'} with its trades, imports, tags and notes. This cannot be undone.`}
              />
              <Button variant="danger" onClick={() => setIsDeleteModalOpen(true)}>
                Delete this book
              </Button>
            </Card>
          )}
        </div>
      </div>

      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        dismissDisabled={deleteMutation.isPending}
        title="Delete this book?"
        size="md"
      >
        <p className="text-ink-2">
          Delete <strong className="text-ink">{account?.name}</strong> and every trade, import, tag and note in it? You
          cannot undo this.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setIsDeleteModalOpen(false)} disabled={deleteMutation.isPending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => deleteMutation.mutate()} isLoading={deleteMutation.isPending}>
            {deleteMutation.isPending ? 'Deleting...' : 'Delete book'}
          </Button>
        </div>
      </Modal>
    </div>
  );
};
