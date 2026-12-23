import React, { useState } from 'react';
import { extractApiErrorMessage } from '../journal/manualTradeHelpers';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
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
        title: 'Book created',
        description: `"${newAccount.name}" is ready for trades.`,
      });
    },
    onError: (err: Error) => {
      addToast({
        type: 'error',
        title: 'Not created',
        description: extractApiErrorMessage(err, 'Try again.'),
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
      subtitle="Each book keeps its own trades, tags and imports"
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field label="Book name">
          <input
            type="text"
            data-autofocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Equity intraday"
            className="field"
          />
        </Field>
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          <Field label="Broker / Platform (optional)">
            <input
              type="text"
              value={broker}
              onChange={(e) => setBroker(e.target.value)}
              placeholder="e.g. Zerodha, MT5"
              className="field"
            />
          </Field>
          <Field label="Account number (optional)">
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              className="field"
            />
          </Field>
        </div>
        <Field label="Source Timezone" hint="Decides which day a trade falls on. Amounts are always in INR (₹).">
          <select value={sourceTimezone} onChange={(e) => setSourceTimezone(e.target.value)} className="field">
            <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
            <option value="UTC">UTC</option>
            <option value="America/New_York">America/New_York (EST/EDT)</option>
            <option value="Europe/London">Europe/London (GMT/BST)</option>
            <option value="Europe/Helsinki">Europe/Helsinki (EET/EEST)</option>
            <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
          </select>
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setCreateAccountModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={createMutation.isPending}>
            Create Book
          </Button>
        </div>
      </form>
    </Modal>
  );
};
