import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useAccountStore } from '../../stores/useAccountStore';
import { accountsApi } from '../../api/accountsApi';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToastStore } from '../../stores/useToastStore';

export const CreateAccountModal: React.FC = () => {
  const { isCreateAccountModalOpen, setCreateAccountModalOpen, setSelectedAccountId } =
    useAccountStore();
  const queryClient = useQueryClient();
  const { addToast } = useToastStore();

  const [name, setName] = useState('');
  const [broker, setBroker] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [sourceTimezone, setSourceTimezone] = useState('UTC');
  const [hasStartingBalance, setHasStartingBalance] = useState(false);
  const [initialBalance, setInitialBalance] = useState<string>('');

  const createMutation = useMutation({
    mutationFn: accountsApi.createAccount,
    onSuccess: (newAccount) => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      setSelectedAccountId(newAccount.id);
      setCreateAccountModalOpen(false);
      setName('');
      setBroker('');
      setAccountNumber('');
      setInitialBalance('');
      setHasStartingBalance(false);
      addToast({
        type: 'success',
        title: 'Account Created',
        description: `Successfully created "${newAccount.name}"`,
      });
    },
    onError: (err: Error) => {
      addToast({
        type: 'error',
        title: 'Creation Failed',
        description: err.message,
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    let balance: number | null = null;
    if (hasStartingBalance && initialBalance.trim()) {
      const parsed = parseFloat(initialBalance);
      if (!isNaN(parsed)) balance = parsed;
    }

    createMutation.mutate({
      name: name.trim(),
      broker: broker.trim() || null,
      account_number: accountNumber.trim() || null,
      currency,
      source_timezone: sourceTimezone,
      initial_balance: balance,
    });
  };

  return (
    <Modal
      isOpen={isCreateAccountModalOpen}
      onClose={() => setCreateAccountModalOpen(false)}
      title="Create Trading Book"
      subtitle="Set up a new trading account book to isolate analytics and imports"
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Account Name <span className="text-rose-400">*</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Live MT5 Personal, Prop 50k..."
            className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Broker</label>
            <input
              type="text"
              value={broker}
              onChange={(e) => setBroker(e.target.value)}
              placeholder="e.g. IC Markets, FTMO..."
              className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Account / Login #
            </label>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="Optional ticket/ID"
              className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="INR">INR (₹)</option>
              <option value="JPY">JPY (¥)</option>
              <option value="AUD">AUD ($)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Source Timezone
            </label>
            <select
              value={sourceTimezone}
              onChange={(e) => setSourceTimezone(e.target.value)}
              className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="UTC">UTC (Universal)</option>
              <option value="America/New_York">America/New_York (EST/EDT)</option>
              <option value="Europe/London">Europe/London (GMT/BST)</option>
              <option value="Europe/Helsinki">Europe/Helsinki (EET/EEST)</option>
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-[#1E2638]/70">
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="text-xs font-medium text-slate-200">Configure Starting Balance</span>
              <p className="text-[11px] text-slate-400">
                Enables equity balance curve & total return % calculations
              </p>
            </div>
            <input
              type="checkbox"
              id="enable_balance"
              checked={hasStartingBalance}
              onChange={(e) => setHasStartingBalance(e.target.checked)}
              className="w-4 h-4 rounded bg-[#161D2E] border-slate-700 text-blue-600 focus:ring-blue-500"
            />
          </div>

          {hasStartingBalance && (
            <div className="mt-2 animate-in fade-in duration-100">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Initial Balance ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                placeholder="e.g. 10000.00"
                className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#1E2638]">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setCreateAccountModalOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={createMutation.isPending}
          >
            Create Book
          </Button>
        </div>
      </form>
    </Modal>
  );
};
