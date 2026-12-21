import React, { useState, useEffect, useId, useMemo, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { analyticsApi } from '../../api/analyticsApi';
import { tradesApi } from '../../api/tradesApi';
import { tagsApi } from '../../api/tagsApi';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { useToastStore } from '../../stores/useToastStore';
import type { ExitResult, Trade, TradeUpdate } from '../../types/trade';
import {
  formatCurrency,
  formatDateTime,
  formatDuration,
  formatPrice,
} from '../../utils/formatters';
import { ManualTradeFields } from './manualTradeForm';
import {
  buildStrategyOptions,
  EXIT_RESULT_OPTIONS,
  extractApiErrorMessage,
  INITIAL_MANUAL_TRADE_VALUES,
  isExitResult,
  isSixFieldManualTrade,
  type ManualTradeFieldErrors,
  type ManualTradeFormValues,
  matchStrategyOption,
  toDateTimeLocalInput,
  validateManualTradeForm,
  validateNetPnl,
} from './manualTradeHelpers';
import { ResultBadge, SideBadge, StrategyChip } from './TradeBadges';
import {
  X,
  Star,
  Clock,
  DollarSign,
  Layers,
  Save,
  Check,
  Pencil,
  Trash2,
  AlertTriangle,
} from 'lucide-react';

interface TradeDetailDrawerProps {
  tradeId: string | null;
  accountId: string;
  currency?: string;
  onClose: () => void;
}

export const TradeDetailDrawer: React.FC<TradeDetailDrawerProps> = ({
  tradeId,
  accountId,
  currency = 'INR',
  onClose,
}) => {
  const queryClient = useQueryClient();
  const { addToast } = useToastStore();

  // Annotations state
  const [notes, setNotes] = useState<string>('');
  const [mistakeCategory, setMistakeCategory] = useState<string>('');
  const [rating, setRating] = useState<number | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);

  // Edit manual trade state
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [editValues, setEditValues] = useState<ManualTradeFormValues>(INITIAL_MANUAL_TRADE_VALUES);
  const [editFieldErrors, setEditFieldErrors] = useState<ManualTradeFieldErrors>({});
  const [editDate, setEditDate] = useState<string>('');
  const [editInitialDate, setEditInitialDate] = useState<string>('');
  const [editLegacyResult, setEditLegacyResult] = useState<ExitResult | ''>('');
  const [editLegacyPnl, setEditLegacyPnl] = useState<string>('');
  const [editLegacySymbol, setEditLegacySymbol] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  // Guard stale async callbacks & prevent double-submit on edit
  const activeContextRef = useRef<string>(`${accountId}:${tradeId ?? ''}`);
  const editEpochRef = useRef<number>(0);
  const editLockRef = useRef<boolean>(false);
  const editSubmitIdRef = useRef<number>(0);
  const activeEditSubmitIdRef = useRef<number | null>(null);
  const lastPopulatedKeyRef = useRef<string | null>(null);

  const legacyDateId = useId();
  const legacyResultLabelId = useId();
  const legacyPnlId = useId();
  const legacySymbolId = useId();

  // Delete modal state
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);

  const { data: trade, isLoading } = useQuery({
    queryKey: ['trade', tradeId],
    queryFn: () => (tradeId ? tradesApi.getTrade(tradeId, accountId) : null),
    enabled: !!tradeId,
  });

  const { data: accountTags = [] } = useQuery({
    queryKey: ['tags', accountId],
    queryFn: () => tagsApi.getTags(accountId),
    enabled: !!accountId,
  });

  const { data: summary } = useQuery({
    queryKey: ['analytics', 'summary', accountId],
    queryFn: () => analyticsApi.getSummary(accountId),
    enabled: !!tradeId && !!accountId,
  });

  const strategyOptions = useMemo(
    () => buildStrategyOptions(accountTags, summary?.strategies || [], trade?.strategy),
    [accountTags, summary?.strategies, trade?.strategy]
  );

  const populateEditForm = (currentTrade: Trade) => {
    if (isSixFieldManualTrade(currentTrade)) {
      const options = buildStrategyOptions(
        accountTags,
        summary?.strategies || [],
        currentTrade.strategy
      );
      setEditValues({
        symbol: currentTrade.symbol || '',
        tradeType: currentTrade.trade_type || '',
        quantity:
          currentTrade.quantity !== null && currentTrade.quantity !== undefined
            ? String(currentTrade.quantity)
            : '',
        netPnl:
          currentTrade.net_pnl !== null && currentTrade.net_pnl !== undefined
            ? String(currentTrade.net_pnl)
            : '',
        strategy: matchStrategyOption(currentTrade.strategy, options),
        customStrategy: '',
        result: isExitResult(currentTrade.result) ? currentTrade.result : '',
      });
    } else {
      const localIso = toDateTimeLocalInput(currentTrade.close_time);
      setEditDate(localIso);
      setEditInitialDate(localIso);
      // Preserve legacy WIN/LOSS/null as unclassified; never guess an exit
      setEditLegacyResult(isExitResult(currentTrade.result) ? currentTrade.result : '');
      setEditLegacyPnl(
        currentTrade.net_pnl !== null && currentTrade.net_pnl !== undefined
          ? String(currentTrade.net_pnl)
          : ''
      );
      setEditLegacySymbol(currentTrade.symbol || '');
    }
    setEditFieldErrors({});
    setEditError(null);
  };

  useEffect(() => {
    activeContextRef.current = `${accountId}:${tradeId ?? ''}`;
    editEpochRef.current += 1;
    editLockRef.current = false;
    activeEditSubmitIdRef.current = null;
    setIsEditing(false);
    setIsSavingEdit(false);
    setEditFieldErrors({});
    setEditError(null);
    lastPopulatedKeyRef.current = null;
  }, [tradeId, accountId]);

  useEffect(() => {
    if (!trade) return;
    const contextKey = `${accountId}:${trade.id}`;
    const isNewRecord = lastPopulatedKeyRef.current !== contextKey;
    if (isNewRecord || !isEditing) {
      setNotes(trade.annotation?.notes || '');
      setMistakeCategory(trade.annotation?.mistake_category || '');
      setRating(trade.annotation?.rating ?? null);
      setSelectedTagIds(trade.tags ? trade.tags.map((t) => t.id) : []);
      populateEditForm(trade);
      if (isNewRecord) {
        setIsEditing(false);
        lastPopulatedKeyRef.current = contextKey;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade, accountId]);

  const invalidateQueries = () => {
    // Live query hierarchy: ['trade'|'trades'|'analytics'|'tags', ...].
    // The ['analytics'] prefix covers summary, equity-curve, calendar,
    // breakdowns, and distribution queries.
    queryClient.invalidateQueries({ queryKey: ['trade', tradeId] });
    queryClient.invalidateQueries({ queryKey: ['trades'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
  };

  const updateAnnotationMutation = useMutation({
    mutationFn: (data: {
      notes?: string | null;
      mistake_category?: string | null;
      rating?: number | null;
      tag_ids?: string[];
    }) => {
      if (!tradeId) throw new Error('No trade selected');
      return tradesApi.updateAnnotation(tradeId, data, accountId);
    },
    onSuccess: () => {
      invalidateQueries();
      addToast({
        title: 'Annotation Saved',
        description: 'Trade notes, tags, and review updated.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Save Failed',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  const editTradeMutation = useMutation({
    mutationFn: (vars: {
      tradeId: string;
      accountId: string;
      data: TradeUpdate;
      epoch: number;
      submitId: number;
    }) => tradesApi.updateTrade(vars.tradeId, vars.data, vars.accountId),
    onSuccess: (_updated, vars) => {
      queryClient.invalidateQueries({ queryKey: ['trade', vars.tradeId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });

      if (vars.submitId === activeEditSubmitIdRef.current) {
        editLockRef.current = false;
        activeEditSubmitIdRef.current = null;
        setIsSavingEdit(false);
      }

      const isCurrentContext =
        activeContextRef.current === `${vars.accountId}:${vars.tradeId}` &&
        editEpochRef.current === vars.epoch;

      addToast({
        title: 'Trade Updated',
        description: 'Trade core details have been updated.',
        type: 'success',
      });

      if (!isCurrentContext) return;
      setIsEditing(false);
      setEditFieldErrors({});
      setEditError(null);
    },
    onError: (err: unknown, vars) => {
      if (vars.submitId === activeEditSubmitIdRef.current) {
        editLockRef.current = false;
        activeEditSubmitIdRef.current = null;
        setIsSavingEdit(false);
      }

      const isCurrentContext =
        activeContextRef.current === `${vars.accountId}:${vars.tradeId}` &&
        editEpochRef.current === vars.epoch;

      if (!isCurrentContext) return;

      const msg = extractApiErrorMessage(err, 'Failed to update trade');
      setEditError(msg);
      addToast({
        title: 'Update Failed',
        description: msg,
        type: 'error',
      });
    },
  });

  const deleteTradeMutation = useMutation({
    mutationFn: () => {
      if (!tradeId) throw new Error('No trade selected');
      return tradesApi.deleteTrade(tradeId, accountId);
    },
    onSuccess: () => {
      invalidateQueries();
      setShowDeleteModal(false);
      addToast({
        title: 'Trade Deleted',
        description: 'Trade record has been removed.',
        type: 'success',
      });
      onClose();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || err.message || 'Failed to delete trade';
      addToast({
        title: 'Delete Failed',
        description: msg,
        type: 'error',
      });
    },
  });

  if (!tradeId) return null;

  const handleSaveAnnotations = () => {
    updateAnnotationMutation.mutate({
      notes: notes.trim() || null,
      mistake_category: mistakeCategory || null,
      rating: rating,
      tag_ids: selectedTagIds,
    });
  };

  const handleEditFieldChange = <K extends keyof ManualTradeFormValues>(
    field: K,
    value: ManualTradeFormValues[K]
  ) => {
    setEditValues((prev) => ({ ...prev, [field]: value }));
    const errorKey: keyof ManualTradeFieldErrors =
      field === 'customStrategy' ? 'strategy' : field;
    if (editFieldErrors[errorKey]) {
      setEditFieldErrors((prev) => {
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
    }
    if (editError) setEditError(null);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trade || !tradeId || editLockRef.current) return;

    const isSixField = isSixFieldManualTrade(trade);
    let payload: TradeUpdate;

    if (isSixField) {
      const validation = validateManualTradeForm(editValues);
      if (!validation.payload) {
        setEditFieldErrors(validation.errors);
        setEditError(validation.error || 'Please check the highlighted fields.');
        return;
      }
      setEditFieldErrors({});
      setEditError(null);
      payload = {
        symbol: validation.payload.symbol,
        trade_type: validation.payload.trade_type,
        quantity: validation.payload.quantity,
        net_pnl: validation.payload.net_pnl,
        strategy: validation.payload.strategy,
        result: validation.payload.result,
      };
    } else {
      const pnlCheck = validateNetPnl(editLegacyPnl);
      if (pnlCheck.error) {
        setEditError(pnlCheck.error);
        return;
      }
      setEditError(null);
      payload = {
        net_pnl: pnlCheck.value,
        symbol: editLegacySymbol.trim() ? editLegacySymbol.trim().toUpperCase() : null,
      };
      if (editDate && editDate !== editInitialDate) {
        const parsedDate = new Date(editDate);
        if (!isNaN(parsedDate.getTime())) {
          payload.date = parsedDate.toISOString();
        }
      }
      // Never guess an exit or overwrite legacy WIN/LOSS/null unless explicitly changed
      if (editLegacyResult && isExitResult(editLegacyResult) && editLegacyResult !== trade.result) {
        payload.result = editLegacyResult;
      }
    }

    const submitId = editSubmitIdRef.current + 1;
    editSubmitIdRef.current = submitId;
    activeEditSubmitIdRef.current = submitId;
    editLockRef.current = true;
    setIsSavingEdit(true);

    editTradeMutation.mutate({
      tradeId,
      accountId,
      data: payload,
      epoch: editEpochRef.current,
      submitId,
    });
  };

  const toggleTag = (tagId: string) => {
    if (selectedTagIds.includes(tagId)) {
      setSelectedTagIds(selectedTagIds.filter((id) => id !== tagId));
    } else {
      setSelectedTagIds([...selectedTagIds, tagId]);
    }
  };

  const isWin = trade ? trade.net_pnl > 0 : false;
  const isLoss = trade ? trade.net_pnl < 0 : false;

  // Calculate Risk-to-Reward if Stop Loss and Open Price are present
  let rrRatio: string | null = null;
  if (
    trade &&
    trade.open_price !== null &&
    trade.open_price !== undefined &&
    trade.stop_loss !== null &&
    trade.stop_loss > 0 &&
    trade.take_profit !== null &&
    trade.take_profit > 0
  ) {
    const risk = Math.abs(trade.open_price - trade.stop_loss);
    const reward = Math.abs(trade.take_profit - trade.open_price);
    if (risk > 0) {
      rrRatio = `1 : ${(reward / risk).toFixed(2)}`;
    }
  }

  const mistakeOptions = [
    { value: '', label: 'None / Followed Plan' },
    { value: 'FOMO_CHASING', label: 'FOMO / Chasing Move' },
    { value: 'EARLY_EXIT', label: 'Early Exit / Cut Winner' },
    { value: 'MOVED_STOP_LOSS', label: 'Moved Stop Loss / Widened Risk' },
    { value: 'OVER_LEVERAGED', label: 'Over-leveraged / Oversized' },
    { value: 'REVENGE_TRADE', label: 'Revenge Trading' },
    { value: 'EXECUTION_ERROR', label: 'Execution / Fat Finger Error' },
    { value: 'NEWS_GAMBLING', label: 'High Impact News Gambling' },
  ];

  const hasBrokerExecutionDetails =
    trade &&
    (trade.open_price !== null ||
      trade.close_price !== null ||
      trade.duration_seconds !== null);

  const isSixFieldTrade = trade ? isSixFieldManualTrade(trade) : false;

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
        <div
          className="w-full max-w-lg bg-[#0F1420] border-l border-[#1E2638] h-full overflow-y-auto flex flex-col shadow-2xl animate-in slide-in-from-right duration-300"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trade-drawer-title"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between p-4 border-b border-[#1E2638] sticky top-0 bg-[#0F1420]/95 backdrop-blur-md z-10">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 id="trade-drawer-title" className="text-base font-bold text-slate-100 font-sans">
                Trade #{trade?.ticket || '...'}
              </h2>
              {trade?.trade_type && <SideBadge tradeType={trade.trade_type} />}
              {trade && <ResultBadge result={trade.result} />}
              {trade?.strategy && <StrategyChip strategy={trade.strategy} />}
            </div>
            <div className="flex items-center gap-1.5">
              {trade?.source === 'MANUAL' && !isEditing && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    populateEditForm(trade);
                    setIsEditing(true);
                  }}
                  aria-label="Edit trade"
                >
                  <Pencil className="w-3.5 h-3.5 mr-1" />
                  <span>Edit</span>
                </Button>
              )}
              <Button
                variant="danger"
                size="sm"
                onClick={() => setShowDeleteModal(true)}
                aria-label="Delete trade"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1" />
                <span>Delete</span>
              </Button>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-[#161D2E] transition"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {isLoading || !trade ? (
            <div className="flex-1 flex items-center justify-center p-12 text-slate-500 text-xs">
              Loading trade record...
            </div>
          ) : (
            <div className="flex-1 p-5 space-y-6">
              {/* EDIT FORM (FOR MANUAL TRADES) */}
              {isEditing ? (
                <form
                  onSubmit={handleEditSubmit}
                  noValidate
                  className="bg-[#0A0E17] border border-indigo-500/30 rounded-xl p-4 space-y-4 animate-in fade-in duration-150"
                  aria-label="Edit Trade Form"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-[#1E2638]">
                    <span className="text-xs font-semibold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Manual Trade</span>
                    </span>
                    <button
                      type="button"
                      disabled={isSavingEdit}
                      onClick={() => {
                        setIsEditing(false);
                        setEditFieldErrors({});
                        setEditError(null);
                      }}
                      className="text-slate-400 hover:text-slate-200 text-xs disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>

                  {editError && (
                    <div
                      role="alert"
                      className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 text-xs flex items-center justify-between gap-2"
                    >
                      <span>{editError}</span>
                      <button
                        type="button"
                        onClick={() => setEditError(null)}
                        aria-label="Dismiss error"
                        className="text-rose-400 hover:text-rose-300 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {isSixFieldTrade ? (
                    <ManualTradeFields
                      values={editValues}
                      strategyOptions={strategyOptions}
                      errors={editFieldErrors}
                      disabled={isSavingEdit}
                      onChange={handleEditFieldChange}
                    />
                  ) : (
                    <div className="space-y-3">
                      <p className="text-[11px] text-slate-400">
                        Legacy manual entry. Existing annotations and unclassified result are preserved unless you select an exit below.
                      </p>

                      {/* 1. Date & Time */}
                      <div>
                        <label
                          htmlFor={legacyDateId}
                          className="block text-xs font-medium text-slate-300 mb-1"
                        >
                          Date &amp; Time
                        </label>
                        <input
                          id={legacyDateId}
                          type="datetime-local"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          disabled={isSavingEdit}
                          className="w-full bg-[#0D131F] border border-[#1E2638] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-mono"
                        />
                      </div>

                      {/* 2. Exit Result (optional, no guessed exit) */}
                      <div>
                        <span
                          id={legacyResultLabelId}
                          className="block text-xs font-medium text-slate-300 mb-1"
                        >
                          Result{' '}
                          <span className="text-slate-500 font-normal">
                            ({isExitResult(trade.result) ? 'Exit classified' : 'Unclassified'})
                          </span>
                        </span>
                        <div
                          role="group"
                          aria-labelledby={legacyResultLabelId}
                          className="grid grid-cols-2 gap-2"
                        >
                          {EXIT_RESULT_OPTIONS.map((opt) => {
                            const selected = editLegacyResult === opt.value;
                            let activeStyle = 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200';
                            if (opt.value === 'TP') {
                              activeStyle = 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300';
                            } else if (opt.value === 'SL') {
                              activeStyle = 'bg-rose-500/20 border-rose-500/50 text-rose-300';
                            } else if (opt.value === 'TRAILING_SL') {
                              activeStyle = 'bg-amber-500/20 border-amber-500/50 text-amber-300';
                            }
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={isSavingEdit}
                                aria-pressed={selected}
                                onClick={() =>
                                  setEditLegacyResult(
                                    !isExitResult(trade.result) && selected ? '' : opt.value
                                  )
                                }
                                className={`px-2 py-1.5 rounded-lg border text-xs font-medium transition ${
                                  selected
                                    ? activeStyle
                                    : 'bg-[#0D131F] border-[#1E2638] text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        {!isExitResult(trade.result) && !editLegacyResult && (
                          <p className="mt-1 text-[10px] text-slate-500">
                            Leaving unset keeps this trade unclassified.
                          </p>
                        )}
                      </div>

                      {/* 3. Net P&L (₹) — signed, never flips */}
                      <div>
                        <label
                          htmlFor={legacyPnlId}
                          className="block text-xs font-medium text-slate-300 mb-1"
                        >
                          Net P&amp;L (₹) <span className="text-rose-400">*</span>
                        </label>
                        <input
                          id={legacyPnlId}
                          type="text"
                          inputMode="decimal"
                          value={editLegacyPnl}
                          onChange={(e) => {
                            setEditLegacyPnl(e.target.value);
                            if (editError) setEditError(null);
                          }}
                          placeholder="e.g. 150.00 or -50.00"
                          disabled={isSavingEdit}
                          required
                          className="w-full bg-[#0D131F] border border-[#1E2638] rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 font-mono"
                        />
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          Signed, up to 2 decimals. Sign is kept as entered.
                        </p>
                      </div>

                      {/* 4. Symbol (Optional) */}
                      <div>
                        <label
                          htmlFor={legacySymbolId}
                          className="block text-xs font-medium text-slate-300 mb-1"
                        >
                          Symbol <span className="text-slate-500 font-normal">(Optional)</span>
                        </label>
                        <input
                          id={legacySymbolId}
                          type="text"
                          maxLength={50}
                          value={editLegacySymbol}
                          onChange={(e) => setEditLegacySymbol(e.target.value)}
                          placeholder="e.g. BTCUSD"
                          disabled={isSavingEdit}
                          className="w-full bg-[#0D131F] border border-[#1E2638] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 uppercase"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E2638]">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setIsEditing(false);
                        setEditFieldErrors({});
                        setEditError(null);
                      }}
                      disabled={isSavingEdit}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      isLoading={isSavingEdit}
                      disabled={isSavingEdit}
                    >
                      Save Changes
                    </Button>
                  </div>
                </form>
              ) : (
                /* P&L Hero Card */
                <div className="bg-[#0A0E17] border border-[#1E2638] rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                        Net Realized P&L
                      </span>
                      {trade.source === 'MANUAL' ? (
                        <span className="px-1.5 py-0.2 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[10px] font-medium">
                          MANUAL ENTRY
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-medium">
                          IMPORTED EXECUTION
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-2xl font-bold font-mono tracking-tight mt-0.5 ${
                        isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-300'
                      }`}
                    >
                      {formatCurrency(trade.net_pnl, currency, true)}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 uppercase tracking-wider block">
                      Symbol
                    </span>
                    <span className="text-lg font-bold text-slate-100 font-sans">
                      {trade.symbol || '—'}
                    </span>
                  </div>
                </div>
              )}

              {/* Execution Details Grid */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <span>Execution Timeline & Pricing</span>
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs bg-[#0A0E17] border border-[#1E2638] rounded-xl p-3 font-mono">
                  {trade.open_time && (
                    <div>
                      <span className="text-slate-500 text-[10px] block">Open Time</span>
                      <span className="text-slate-200">{formatDateTime(trade.open_time)}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500 text-[10px] block">
                      {trade.open_time ? 'Close Time' : 'Date & Time'}
                    </span>
                    <span className="text-slate-200">{formatDateTime(trade.close_time)}</span>
                  </div>
                  {trade.open_price !== null && trade.open_price !== undefined && (
                    <div className="pt-2 border-t border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Open Price</span>
                      <span className="text-slate-200 font-bold">{formatPrice(trade.open_price)}</span>
                    </div>
                  )}
                  {trade.close_price !== null && trade.close_price !== undefined && (
                    <div className="pt-2 border-t border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Close Price</span>
                      <span className="text-slate-200 font-bold">{formatPrice(trade.close_price)}</span>
                    </div>
                  )}
                  {trade.quantity !== null && trade.quantity !== undefined && (
                    <div className="pt-2 border-t border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Position Size</span>
                      <span className="text-slate-200">{trade.quantity} Lots</span>
                    </div>
                  )}
                  {trade.duration_seconds !== null && trade.duration_seconds !== undefined && (
                    <div className="pt-2 border-t border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Duration</span>
                      <span className="text-slate-200">{formatDuration(trade.duration_seconds)}</span>
                    </div>
                  )}
                  {trade.stop_loss !== null && trade.stop_loss !== undefined && trade.stop_loss > 0 && (
                    <div className="pt-2 border-t border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Stop Loss</span>
                      <span className="text-rose-400">{formatPrice(trade.stop_loss)}</span>
                    </div>
                  )}
                  {trade.take_profit !== null && trade.take_profit !== undefined && trade.take_profit > 0 && (
                    <div className="pt-2 border-t border-[#1E2638]">
                      <span className="text-slate-500 text-[10px] block">Take Profit</span>
                      <span className="text-emerald-400">{formatPrice(trade.take_profit)}</span>
                    </div>
                  )}
                  {rrRatio && (
                    <div className="pt-2 border-t border-[#1E2638] col-span-2">
                      <span className="text-slate-500 text-[10px] block">Planned Risk:Reward</span>
                      <span className="text-blue-400 font-semibold">{rrRatio}</span>
                    </div>
                  )}
                  {!hasBrokerExecutionDetails && (
                    <div className="col-span-2 text-[11px] text-slate-500 italic">
                      Manual trade entry — execution ticks and broker pricing are not present.
                    </div>
                  )}
                </div>
              </div>

              {/* Financial Cost Breakdown */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-blue-400" />
                  <span>Financial Ledger Breakdown</span>
                </h3>
                <div className="bg-[#0A0E17] border border-[#1E2638] rounded-xl p-3 text-xs space-y-1.5 font-mono">
                  {trade.gross_pnl !== null && trade.gross_pnl !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Gross Profit / Loss:</span>
                      <span className="text-slate-200 font-semibold">
                        {formatCurrency(trade.gross_pnl, currency, true)}
                      </span>
                    </div>
                  )}
                  {trade.commission !== null && trade.commission !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Broker Commission:</span>
                      <span className="text-slate-300">
                        {formatCurrency(trade.commission, currency)}
                      </span>
                    </div>
                  )}
                  {trade.taxes !== null && trade.taxes !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Taxes / Fees:</span>
                      <span className="text-slate-300">{formatCurrency(trade.taxes, currency)}</span>
                    </div>
                  )}
                  {trade.swap !== null && trade.swap !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Overnight Swap:</span>
                      <span className="text-slate-300">{formatCurrency(trade.swap, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-[#1E2638] font-bold">
                    <span className="text-slate-200">Net Realized P&L:</span>
                    <span className={isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-300'}>
                      {formatCurrency(trade.net_pnl, currency, true)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Journal Annotations & Logic */}
              <div className="space-y-4 pt-2 border-t border-[#1E2638]">
                <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-400" />
                  <span>Trade Logic & Reason</span>
                </h3>

                {/* Notes Area */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 block font-medium">
                    Why did you take this trade? (Notes / Plan / Psychology)
                  </label>
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Record trade reasoning, market conditions, breakout confirmation, emotions..."
                    className="w-full bg-[#080B11] border border-[#1E2638] rounded-lg p-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-sans"
                  />
                </div>

                {/* Execution Rating */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 block">Execution Discipline Rating</label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(rating === star ? null : star)}
                        className="p-1 rounded hover:bg-[#161D2E] transition text-slate-600 hover:text-amber-400"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            rating && rating >= star
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs text-slate-500 ml-2 font-mono">
                      {rating ? `${rating} / 5 Stars` : 'Unrated'}
                    </span>
                  </div>
                </div>

                {/* Mistake Category */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 block">Behavioral / Execution Error</label>
                  <select
                    value={mistakeCategory}
                    onChange={(e) => setMistakeCategory(e.target.value)}
                    className="w-full bg-[#080B11] border border-[#1E2638] rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    {mistakeOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tags Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 block">Strategy & Setup Tags</label>
                  {accountTags.length === 0 ? (
                    <div className="text-[11px] text-slate-500 italic">
                      No custom tags created yet for this account. Create tags in the Tags tab.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {accountTags.map((tag) => {
                        const isSelected = selectedTagIds.includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() => toggleTag(tag.id)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition flex items-center gap-1.5 ${
                              isSelected
                                ? 'border-indigo-500 text-white shadow-xs'
                                : 'border-[#1E2638] bg-[#0A0E17] text-slate-400 hover:text-slate-200'
                            }`}
                            style={{
                              backgroundColor: isSelected ? `${tag.color}30` : undefined,
                              borderColor: isSelected ? tag.color : undefined,
                              color: isSelected ? '#FFFFFF' : undefined,
                            }}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: tag.color }}
                            />
                            <span>{tag.name}</span>
                            {isSelected && <Check className="w-3 h-3 ml-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Drawer Footer Actions */}
          <div className="p-4 border-t border-[#1E2638] bg-[#0F1420] sticky bottom-0 flex items-center justify-between gap-3">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSaveAnnotations}
              disabled={updateAnnotationMutation.isPending || isLoading}
            >
              <Save className="w-3.5 h-3.5 mr-1.5" />
              <span>{updateAnnotationMutation.isPending ? 'Saving...' : 'Save Notes & Tags'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Trade"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-300 text-xs">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-200">
                Are you sure you want to delete Trade #{trade?.ticket || '...'}?
              </p>
              <p className="mt-1 text-rose-300/80">
                This will permanently remove this trade and its associated tags and notes. Account analytics, equity curves, and KPIs will be dynamically recalculated. This action cannot be undone.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#1E2638]">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowDeleteModal(false)}
              disabled={deleteTradeMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => deleteTradeMutation.mutate()}
              isLoading={deleteTradeMutation.isPending}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              <span>Delete Permanently</span>
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};
