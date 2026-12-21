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
  const [currency] = useState('INR');
  const [sourceTimezone, setSourceTimezone] = useState('Asia/Kolkata');

  const createMutation = useMutation({
    mutationFn: accountsApi.createAccount,
    onSuccess: (newAccount) => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      setSelectedAccountId(newAccount.id);
      setCreateAccountModalOpen(false);
      setName('');
      setBroker('');
      setAccountNumber('');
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

    createMutation.mutate({
      name: name.trim(),
      broker: broker.trim() || null,
      account_number: accountNumber.trim() || null,
      currency,
      source_timezone: sourceTimezone,
    });
  };

  return (
    <Modal
      isOpen={isCreateAccountModalOpen}
      onClose={() => setCreateAccountModalOpen(false)}
      title="Create Trading Book"
      subtitle="Set up a new trading account book to isolate manual logs, analytics, and imports"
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
            placeholder="e.g. Personal Manual Book, XAUUSD Journal..."
            className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Broker / Platform</label>
            <input
              type="text"
              value={broker}
              onChange={(e) => setBroker(e.target.value)}
              placeholder="e.g. MT5, Manual Book, Zerodha..."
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Currency</label>
            <input
              type="text"
              readOnly
              value="INR (₹)"
              className="w-full bg-[#161D2E]/60 border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-300 font-mono cursor-default"
            />
            <p className="mt-1 text-[10px] text-slate-500">
              All monetary values display in INR (₹) with Indian grouping.
            </p>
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
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC (Universal)</option>
              <option value="America/New_York">America/New_York (EST/EDT)</option>
              <option value="Europe/London">Europe/London (GMT/BST)</option>
              <option value="Europe/Helsinki">Europe/Helsinki (EET/EEST)</option>
              <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
            </select>
          </div>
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
