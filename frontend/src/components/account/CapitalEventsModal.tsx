import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { accountsApi } from '../../api/accountsApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { useToastStore } from '../../stores/useToastStore';
import type { CapitalEventCreate } from '../../types/trade';

export const CapitalEventsModal: React.FC = () => {
  const { selectedAccountId, isCapitalEventsModalOpen, setCapitalEventsModalOpen } =
    useAccountStore();
  const queryClient = useQueryClient();
  const { addToast } = useToastStore();

  const nowLocal = new Date();
  const localIsoString = new Date(nowLocal.getTime() - nowLocal.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  const [eventType, setEventType] = useState<'DEPOSIT' | 'WITHDRAWAL'>('DEPOSIT');
  const [amountInput, setAmountInput] = useState<string>('');
  const [date, setDate] = useState<string>(localIsoString);
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Fetch capital events for selected account
  const { data: events = [], isLoading } = useQuery({
    queryKey: ['capital_events', selectedAccountId],
    queryFn: () => (selectedAccountId ? accountsApi.getCapitalEvents(selectedAccountId) : []),
    enabled: !!selectedAccountId && isCapitalEventsModalOpen,
  });

  const invalidateAnalytics = () => {
    // Live hierarchy only: capital events, analytics (covers KPI summary +
    // equity curve), and the accounts list.
    queryClient.invalidateQueries({ queryKey: ['capital_events', selectedAccountId] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: CapitalEventCreate) =>
      accountsApi.createCapitalEvent(selectedAccountId!, payload),
    onSuccess: () => {
      invalidateAnalytics();
      addToast({
        title: `${eventType === 'DEPOSIT' ? 'Deposit' : 'Withdrawal'} added successfully`,
        type: 'success',
      });
      setAmountInput('');
      setNotes('');
      setFormError(null);
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.error?.message || err.message || 'Failed to record event');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (eventId: string) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return accountsApi.deleteCapitalEvent(eventId, selectedAccountId);
    },
    onSuccess: () => {
      invalidateAnalytics();
      addToast({
        title: 'Capital event removed',
        type: 'success',
      });
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.error?.message || err.message || 'Failed to delete event');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId) {
      setFormError('Please select a trading account first');
      return;
    }

    const parsedAmount = parseFloat(amountInput);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a positive amount');
      return;
    }

    createMutation.mutate({
      event_type: eventType,
      amount: parsedAmount,
      event_date: new Date(date).toISOString(),
      notes: notes.trim() || undefined,
    });
  };

  const handleClose = () => {
    setCapitalEventsModalOpen(false);
    setAmountInput('');
    setNotes('');
    setFormError(null);
  };

  // Calculate summary
  const totalDeposits = events
    .filter((e) => e.event_type === 'DEPOSIT')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalWithdrawals = events
    .filter((e) => e.event_type === 'WITHDRAWAL')
    .reduce((sum, e) => sum + e.amount, 0);
  const netCapitalAdded = totalDeposits - totalWithdrawals;

  return (
    <Modal
      isOpen={isCapitalEventsModalOpen}
      onClose={handleClose}
      title="Manage Capital Added"
      subtitle="Track cash deposits & withdrawals separately from pure trading performance"
      maxWidth="lg"
    >
      <div className="space-y-5">
        {/* Capital Summary Cards */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-[#0D131F] border border-[#1E2638] rounded-lg p-3">
            <span className="text-[11px] font-medium text-slate-400">Total Deposits</span>
            <div className="text-base font-mono font-semibold text-emerald-400 mt-1">
              +${totalDeposits.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-[#0D131F] border border-[#1E2638] rounded-lg p-3">
            <span className="text-[11px] font-medium text-slate-400">Total Withdrawals</span>
            <div className="text-base font-mono font-semibold text-rose-400 mt-1">
              -${totalWithdrawals.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-[#0D131F] border border-[#1E2638] rounded-lg p-3">
            <span className="text-[11px] font-medium text-slate-400">Net Capital Added</span>
            <div
              className={`text-base font-mono font-semibold mt-1 ${
                netCapitalAdded >= 0 ? 'text-indigo-400' : 'text-amber-400'
              }`}
            >
              {netCapitalAdded >= 0 ? '+' : ''}
              ${netCapitalAdded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {/* Form: Add Capital Event */}
        <form
          onSubmit={handleSubmit}
          className="bg-[#0D131F] border border-[#1E2638] rounded-lg p-3.5 space-y-3"
        >
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 text-indigo-400" />
            <span>Record Capital Movement</span>
          </div>

          {formError && (
            <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded text-rose-400 text-xs flex items-center justify-between">
              <span>{formError}</span>
              <button
                type="button"
                onClick={() => setFormError(null)}
                className="text-rose-400 hover:text-rose-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Event Type */}
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Type</label>
              <div className="grid grid-cols-2 gap-1 bg-[#161D2E] p-1 rounded-lg border border-[#1E2638]">
                <button
                  type="button"
                  onClick={() => setEventType('DEPOSIT')}
                  className={`flex items-center justify-center gap-1 py-1 rounded text-xs font-medium transition-colors ${
                    eventType === 'DEPOSIT'
                      ? 'bg-emerald-500/20 text-emerald-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ArrowDownLeft className="w-3 h-3" />
                  <span>Deposit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEventType('WITHDRAWAL')}
                  className={`flex items-center justify-center gap-1 py-1 rounded text-xs font-medium transition-colors ${
                    eventType === 'WITHDRAWAL'
                      ? 'bg-rose-500/20 text-rose-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ArrowUpRight className="w-3 h-3" />
                  <span>Withdraw</span>
                </button>
              </div>
            </div>

            {/* Amount */}
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Amount ($ / ₹)</label>
              <input
                type="number"
                step="any"
                min="0.01"
                required
                placeholder="5000.00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>

            {/* Date */}
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Date & Time</label>
              <input
                type="datetime-local"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-[#161D2E] border border-[#1E2638] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Notes & Submit */}
          <div className="flex gap-2 items-center">
            <input
              type="text"
              placeholder="Optional notes (e.g. Monthly salary injection, payout to bank)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="flex-1 bg-[#161D2E] border border-[#1E2638] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={createMutation.isPending}
            >
              Add Event
            </Button>
          </div>
        </form>

        {/* Ledger List */}
        <div>
          <div className="text-xs font-semibold text-slate-300 mb-2">History Log</div>
          {isLoading ? (
            <div className="text-center py-6 text-xs text-slate-500">Loading capital history...</div>
          ) : events.length === 0 ? (
            <div className="text-center py-6 border border-dashed border-[#1E2638] rounded-lg text-xs text-slate-500">
              No capital deposits or withdrawals recorded yet.
            </div>
          ) : (
            <div className="border border-[#1E2638] rounded-lg overflow-hidden max-h-56 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0D131F] text-slate-400 border-b border-[#1E2638] sticky top-0">
                  <tr>
                    <th className="py-2 px-3 font-medium">Date</th>
                    <th className="py-2 px-3 font-medium">Type</th>
                    <th className="py-2 px-3 font-medium">Amount</th>
                    <th className="py-2 px-3 font-medium">Notes</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2638]/50">
                  {events.map((event) => (
                    <tr key={event.id} className="hover:bg-[#161D2E]/50 transition-colors">
                      <td className="py-2 px-3 text-slate-300 font-mono text-[11px]">
                        {new Date(event.event_date).toLocaleString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            event.event_type === 'DEPOSIT'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {event.event_type === 'DEPOSIT' ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3" />
                          )}
                          {event.event_type}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono font-medium text-slate-100">
                        {event.event_type === 'DEPOSIT' ? '+' : '-'}${event.amount.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-slate-400 text-[11px] truncate max-w-xs">
                        {event.notes || '—'}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(event.id)}
                          disabled={deleteMutation.isPending}
                          className="text-slate-500 hover:text-rose-400 transition-colors p-1"
                          title="Delete record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex justify-end pt-3 border-t border-[#1E2638]">
          <Button type="button" variant="ghost" size="sm" onClick={handleClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};
