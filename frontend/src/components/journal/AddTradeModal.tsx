import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PlusCircle, X, TrendingUp, TrendingDown, ShieldAlert } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { tradesApi } from '../../api/tradesApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { useToastStore } from '../../stores/useToastStore';
import type { ManualTradeCreate } from '../../types/trade';

export const AddTradeModal: React.FC = () => {
  const { selectedAccountId, isAddTradeModalOpen, setAddTradeModalOpen } = useAccountStore();
  const queryClient = useQueryClient();
  const { addToast } = useToastStore();

  const nowLocal = new Date();
  // Format as YYYY-MM-DDTHH:mm for datetime-local input
  const localIsoString = new Date(nowLocal.getTime() - nowLocal.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  const [date, setDate] = useState<string>(localIsoString);
  const [result, setResult] = useState<'WIN' | 'LOSS' | 'TRAILING_SL'>('WIN');
  const [pnlInput, setPnlInput] = useState<string>('');
  const [symbol, setSymbol] = useState<string>('');
  const [logic, setLogic] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (data: ManualTradeCreate) => tradesApi.createManualTrade(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });

      addToast({
        title: 'Trade registered successfully',
        type: 'success',
      });
      handleClose();
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.error?.message || err.message || 'Failed to save trade');
    },
  });

  const handleClose = () => {
    setAddTradeModalOpen(false);
    setPnlInput('');
    setSymbol('');
    setLogic('');
    setFormError(null);
    setResult('WIN');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId) {
      setFormError('Please select a trading account first');
      return;
    }

    const parsedPnl = parseFloat(pnlInput);
    if (isNaN(parsedPnl)) {
      setFormError('Please enter a valid P&L value');
      return;
    }

    // Standardize signed PnL based on result selection
    let signedPnl = parsedPnl;
    if (result === 'LOSS' && signedPnl > 0) {
      signedPnl = -signedPnl;
    } else if (result === 'WIN' && signedPnl < 0) {
      signedPnl = Math.abs(signedPnl);
    }

    const payload: ManualTradeCreate = {
      account_id: selectedAccountId,
      date: new Date(date).toISOString(),
      result,
      net_pnl: signedPnl,
      symbol: symbol.trim() ? symbol.trim().toUpperCase() : null,
      logic: logic.trim() ? logic.trim() : null,
    };

    createMutation.mutate(payload);
  };

  return (
    <Modal
      isOpen={isAddTradeModalOpen}
      onClose={handleClose}
      title="Register Trade"
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 text-xs flex items-center justify-between">
            <span>{formError}</span>
            <button
              type="button"
              onClick={() => setFormError(null)}
              className="text-rose-400 hover:text-rose-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 1. Date & Time */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Date & Time <span className="text-rose-400">*</span>
          </label>
          <input
            type="datetime-local"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="w-full bg-[#0D131F] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {/* 2. Result Selection */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Trade Result <span className="text-rose-400">*</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setResult('WIN')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-all ${
                result === 'WIN'
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400 shadow-sm shadow-emerald-950'
                  : 'bg-[#0D131F] border-[#1E2638] text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span>Win</span>
            </button>

            <button
              type="button"
              onClick={() => setResult('LOSS')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-all ${
                result === 'LOSS'
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-400 shadow-sm shadow-rose-950'
                  : 'bg-[#0D131F] border-[#1E2638] text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <TrendingDown className="w-4 h-4 text-rose-400" />
              <span>Loss</span>
            </button>

            <button
              type="button"
              onClick={() => setResult('TRAILING_SL')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-all ${
                result === 'TRAILING_SL'
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-400 shadow-sm shadow-amber-950'
                  : 'bg-[#0D131F] border-[#1E2638] text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>Trailing SL</span>
            </button>
          </div>
        </div>

        {/* 3. Realized P&L */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Realized P&L <span className="text-rose-400">*</span>
          </label>
          <div className="relative">
            <input
              type="number"
              step="any"
              value={pnlInput}
              onChange={(e) => setPnlInput(e.target.value)}
              placeholder={result === 'LOSS' ? '-50.00' : '150.00'}
              required
              className="w-full bg-[#0D131F] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 font-mono"
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {result === 'LOSS'
              ? 'Loss will be saved as negative P&L.'
              : result === 'WIN'
              ? 'Win will be saved as positive P&L.'
              : 'Trailing stop can be positive, zero, or minor loss.'}
          </p>
        </div>

        {/* 4. Symbol (Optional) */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Symbol <span className="text-slate-500 font-normal">(Optional)</span>
          </label>
          <input
            type="text"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="e.g. BTCUSD, XAUUSD, ETHINR"
            className="w-full bg-[#0D131F] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 uppercase"
          />
        </div>

        {/* 5. Logic / Reason */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Trade Logic & Reason <span className="text-slate-500 font-normal">(Why did you take this trade?)</span>
          </label>
          <textarea
            value={logic}
            onChange={(e) => setLogic(e.target.value)}
            rows={3}
            placeholder="e.g. 4H resistance breakout with high volume confirmation..."
            className="w-full bg-[#0D131F] border border-[#1E2638] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#1E2638]">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={createMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={createMutation.isPending}
            leftIcon={<PlusCircle className="w-4 h-4" />}
          >
            Save Trade
          </Button>
        </div>
      </form>
    </Modal>
  );
};
