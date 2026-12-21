import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { accountsApi } from '../api/accountsApi';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useToastStore } from '../stores/useToastStore';
import {
  Settings,
  ShieldAlert,
  Save,
  Trash2,
  AlertCircle,
  Plus,
  HelpCircle,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const { selectedAccountId, setSelectedAccountId, setCreateAccountModalOpen } = useAccountStore();
  const { addToast } = useToastStore();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [broker, setBroker] = useState('');
  const [sourceTimezone, setSourceTimezone] = useState('UTC');
  const [initialBalance, setInitialBalance] = useState<string>('');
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
      setSourceTimezone(account.source_timezone);
      setInitialBalance(
        account.initial_balance !== null && account.initial_balance !== undefined
          ? String(account.initial_balance)
          : ''
      );
    }
  }, [account]);

  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string;
      broker?: string | null;
      source_timezone?: string;
      initial_balance?: number | null;
    }) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return accountsApi.updateAccount(selectedAccountId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['account', selectedAccountId] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      addToast({
        title: 'Settings Saved',
        description: 'Account configuration successfully updated.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Update Failed',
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
        title: 'Account Deleted',
        description: 'Trading book and associated trade records deleted.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Deletion Failed',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  if (!selectedAccountId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="text-lg font-bold text-slate-100">No Account Selected</h2>
          <p className="text-xs text-slate-400">
            Select or create a trading book before modifying settings.
          </p>
        </div>
        <Button onClick={() => setCreateAccountModalOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Create Account</span>
        </Button>
      </div>
    );
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const balanceNum = initialBalance.trim() === '' ? null : Number(initialBalance.trim());
    updateMutation.mutate({
      name: name.trim(),
      broker: broker.trim() || null,
      source_timezone: sourceTimezone,
      initial_balance: isNaN(balanceNum as number) ? null : balanceNum,
    });
  };

  const timezones = [
    { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
    { value: 'EET', label: 'EET (Eastern European Time - Standard MT4/MT5)' },
    { value: 'America/New_York', label: 'America/New York (EST/EDT)' },
    { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
    { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
    { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT)' },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="pb-2 border-b border-[#1E2638]">
        <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
          Account Settings
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Configure financial balance parameters, source timezones, and book metadata
        </p>
      </div>

      {/* Account Configuration Form */}
      <Card>
        <CardHeader
          title="Book Parameters"
          subtitle="Trading account identity and financial configuration"
          icon={<Settings className="w-4 h-4" />}
        />

        <form onSubmit={handleSave} className="space-y-4 p-1 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-slate-400 block font-medium">Account Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#080B11] border border-[#1E2638] rounded-lg p-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500 font-sans"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-400 block font-medium">Broker</label>
              <input
                type="text"
                placeholder="e.g., IC Markets, FTMO, OANDA"
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                className="w-full bg-[#080B11] border border-[#1E2638] rounded-lg p-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500 font-sans"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-slate-400 block font-medium">Base Currency</label>
              <input
                type="text"
                disabled
                value={account?.currency || 'USD'}
                className="w-full bg-[#080B11]/50 border border-[#1E2638] rounded-lg p-2.5 text-xs text-slate-500 font-mono cursor-not-allowed"
              />
              <span className="text-[10px] text-slate-500 block">
                Currency is fixed at account creation.
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-400 block font-medium">Source Broker Timezone</label>
              <select
                value={sourceTimezone}
                onChange={(e) => setSourceTimezone(e.target.value)}
                className="w-full bg-[#080B11] border border-[#1E2638] rounded-lg p-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500 font-sans"
              >
                {timezones.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Starting Balance Field */}
          <div className="p-4 rounded-xl bg-[#0A0E17] border border-[#1E2638] space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-slate-300 font-semibold text-xs block">
                Initial / Starting Balance (Optional)
              </label>
              <span className="text-[11px] font-mono text-slate-400">
                Current: {account?.initial_balance !== null ? `$${account?.initial_balance}` : 'Not configured'}
              </span>
            </div>

            <input
              type="number"
              step="any"
              placeholder="e.g. 50000 (leave empty if unknown)"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="w-full bg-[#080B11] border border-[#1E2638] rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-blue-500 font-mono"
            />

            <div className="flex items-start gap-2 text-[11px] text-slate-400">
              <HelpCircle className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>
                <strong>Explicit Balance Semantics:</strong> Setting an initial balance enables account balance curve calculations, total return %, and account equity figures. When left empty, the platform strictly reports absolute Cumulative Realized P&L in currency units without fabricating an assumed starting capital.
              </span>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-[#1E2638]">
            <Button type="submit" size="sm" disabled={updateMutation.isPending || isLoading}>
              <Save className="w-3.5 h-3.5 mr-1.5" />
              <span>{updateMutation.isPending ? 'Saving...' : 'Save Changes'}</span>
            </Button>
          </div>
        </form>
      </Card>

      {/* Danger Zone */}
      <Card>
        <CardHeader
          title="Danger Zone"
          subtitle="Irreversible account deletion"
          icon={<ShieldAlert className="w-4 h-4 text-rose-400" />}
        />
        <div className="p-1 space-y-3">
          <p className="text-xs text-slate-400">
            Deleting this trading account will permanently remove all associated trade logs, import batches, tags, and annotations. This action cannot be undone.
          </p>
          <Button variant="danger" size="sm" onClick={() => setIsDeleteModalOpen(true)}>
            <Trash2 className="w-3.5 h-3.5 mr-1.5" />
            <span>Delete This Account</span>
          </Button>
        </div>
      </Card>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Confirm Account Deletion"
        size="sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-300">
            Are you sure you want to delete <strong className="text-slate-100">{account?.name}</strong>? All trades and analytics history will be permanently deleted.
          </p>
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#1E2638]">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDeleteModalOpen(false)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Permanently Delete'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
