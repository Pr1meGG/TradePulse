import { LossToggle } from './LossToggle';
import React, { useState, useEffect, useId, useMemo, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { analyticsApi } from '../../api/analyticsApi';
import { tradesApi } from '../../api/tradesApi';
import { tagsApi } from '../../api/tagsApi';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { Notice } from '../ui/Notice';
import { Pnl } from '../ui/Pnl';
import { useDialog } from '../ui/useDialog';
import { useToastStore } from '../../stores/useToastStore';
import type { ExitResult, Trade, TradeUpdate } from '../../types/trade';
import {
  formatCurrency,
  formatDay,
  formatDuration,
  formatPrice,
  formatTime,
} from '../../utils/formatters';
import { ManualTradeFields } from './manualTradeForm';
import {
  buildStrategyOptions,
  choiceClass,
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
import { Check, ChevronDown, ChevronUp, Pencil, Star, Trash2, X } from 'lucide-react';

const formatClock = (iso: string) => `${formatDay(iso, true)}, ${formatTime(iso)}`;

const MISTAKE_OPTIONS = [
  { value: '', label: 'None, followed the plan' },
  { value: 'FOMO_CHASING', label: 'FOMO or chasing the move' },
  { value: 'EARLY_EXIT', label: 'Early exit, cut a winner' },
  { value: 'MOVED_STOP_LOSS', label: 'Moved the stop loss' },
  { value: 'OVER_LEVERAGED', label: 'Position too large' },
  { value: 'REVENGE_TRADE', label: 'Revenge trade' },
  { value: 'EXECUTION_ERROR', label: 'Order entry error' },
  { value: 'NEWS_GAMBLING', label: 'Gambled on news' },
];

interface TradeDetailDrawerProps {
  tradeId: string | null;
  accountId: string;
  currency?: string;
  onClose: () => void;
  /** Step through the ledger. Left out when the trade is not in the list. */
  onPrevious?: () => void;
  onNext?: () => void;
}

export const TradeDetailDrawer: React.FC<TradeDetailDrawerProps> = ({
  tradeId,
  accountId,
  currency = 'INR',
  onClose,
  onPrevious,
  onNext,
}) => {
  const queryClient = useQueryClient();
  const { addToast } = useToastStore();

  const panelRef = useRef<HTMLDivElement>(null);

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

  const legacyResultLabelId = useId();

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

  const savedTagIds = trade?.tags?.map((tag) => tag.id) ?? [];
  const hasUnsavedReview =
    !!trade &&
    (notes !== (trade.annotation?.notes || '') ||
      mistakeCategory !== (trade.annotation?.mistake_category || '') ||
      rating !== (trade.annotation?.rating ?? null) ||
      selectedTagIds.length !== savedTagIds.length ||
      selectedTagIds.some((id) => !savedTagIds.includes(id)));

  // Escape must not throw away a half-written review or an open edit.
  useDialog(panelRef, {
    isOpen: !!tradeId && !showDeleteModal,
    onClose,
    dismissDisabled: isEditing || hasUnsavedReview,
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

  const isSixFieldTrade = trade ? isSixFieldManualTrade(trade) : false;

  const cancelEdit = () => {
    setIsEditing(false);
    setEditFieldErrors({});
    setEditError(null);
  };

  const executionFacts: Array<[string, string]> = trade
    ? (
        [
          ['Opened', trade.open_time ? formatClock(trade.open_time) : null],
          [trade.open_time ? 'Closed' : 'Date and time', formatClock(trade.close_time)],
          ['Open price', trade.open_price != null ? formatPrice(trade.open_price) : null],
          ['Close price', trade.close_price != null ? formatPrice(trade.close_price) : null],
          ['Lots', trade.quantity != null ? String(trade.quantity) : null],
          ['Held for', trade.duration_seconds != null ? formatDuration(trade.duration_seconds) : null],
          ['Stop loss', trade.stop_loss ? formatPrice(trade.stop_loss) : null],
          ['Take profit', trade.take_profit ? formatPrice(trade.take_profit) : null],
          ['Planned risk to reward', rrRatio],
        ] as Array<[string, string | null]>
      ).filter((fact): fact is [string, string] => fact[1] !== null)
    : [];

  const costs: Array<[string, string]> = trade
    ? (
        [
          ['Gross profit or loss:', trade.gross_pnl != null ? formatCurrency(trade.gross_pnl, currency, true) : null],
          ['Commission:', trade.commission != null ? formatCurrency(trade.commission, currency) : null],
          ['Taxes and fees:', trade.taxes != null ? formatCurrency(trade.taxes, currency) : null],
          ['Overnight swap:', trade.swap != null ? formatCurrency(trade.swap, currency) : null],
        ] as Array<[string, string | null]>
      ).filter((cost): cost is [string, string] => cost[1] !== null)
    : [];

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end">
        <div
          className="enter-fade fixed inset-0 bg-black/55"
          onClick={isEditing || hasUnsavedReview ? undefined : onClose}
          aria-hidden="true"
        />
        <div
          ref={panelRef}
          tabIndex={-1}
          className="enter-drawer relative flex h-full w-full max-w-lg flex-col glass outline-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trade-drawer-title"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-rule py-2 pl-5 pr-3">
            <h2 id="trade-drawer-title" className="min-w-0 truncate text-base font-semibold text-ink">
              Trade #{trade?.ticket || '...'}
            </h2>
            <div className="flex shrink-0 items-center gap-1">
              {(onPrevious || onNext) &&
                (
                  [
                    ['Previous trade', onPrevious, ChevronUp],
                    ['Next trade', onNext, ChevronDown],
                  ] as const
                ).map(([label, step, Icon]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={step}
                    disabled={!step || isEditing || hasUnsavedReview}
                    aria-label={label}
                    title={hasUnsavedReview ? 'Save the review first' : label}
                    className="flex size-10 items-center justify-center rounded-lg text-muted transition-colors enabled:hover:bg-hover enabled:hover:text-ink disabled:opacity-40"
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </button>
                ))}
              {trade?.source === 'MANUAL' && !isEditing && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    populateEditForm(trade);
                    setIsEditing(true);
                  }}
                  aria-label="Edit trade"
                  leftIcon={<Pencil className="size-4" aria-hidden="true" />}
                >
                  Edit
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowDeleteModal(true)}
                aria-label="Delete trade"
                leftIcon={<Trash2 className="size-4" aria-hidden="true" />}
              >
                Delete
              </Button>
              <button
                type="button"
                onClick={onClose}
                className="flex size-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-ink"
                aria-label="Close drawer"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {isLoading || !trade ? (
            <p role="status" className="flex-1 p-5 text-sm text-muted">
              Loading trade...
            </p>
          ) : (
            <div className="min-h-0 flex-1 space-y-7 overflow-y-auto p-5">
              {isEditing ? (
                <form onSubmit={handleEditSubmit} noValidate className="space-y-4" aria-label="Edit Trade Form">
                  {editError && (
                    <Notice tone="loss" role="alert" onDismiss={() => setEditError(null)}>
                      {editError}
                    </Notice>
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
                    <div className="space-y-4">
                      <p className="text-sm text-muted">
                        This is an older manual entry. Its notes and result stay as they are unless you change them.
                      </p>

                      <Field label="Date & Time">
                        <input
                          type="datetime-local"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          disabled={isSavingEdit}
                          className="field num"
                        />
                      </Field>

                      <div>
                        <span id={legacyResultLabelId} className="mb-1.5 block text-sm font-medium text-ink">
                          Result{' '}
                          <span className="font-normal text-muted">
                            ({isExitResult(trade.result) ? 'Exit classified' : 'Unclassified'})
                          </span>
                        </span>
                        <div role="group" aria-labelledby={legacyResultLabelId} className="grid grid-cols-2 gap-2">
                          {EXIT_RESULT_OPTIONS.map((opt) => {
                            const selected = editLegacyResult === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={isSavingEdit}
                                aria-pressed={selected}
                                onClick={() =>
                                  setEditLegacyResult(!isExitResult(trade.result) && selected ? '' : opt.value)
                                }
                                className={choiceClass(selected)}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        {!isExitResult(trade.result) && !editLegacyResult && (
                          <p className="mt-1 text-xs text-muted">Leave unset to keep this trade unclassified.</p>
                        )}
                      </div>

                      <div className="relative">
                        <Field label="Net P&L (₹)" hint="Tap Loss for a losing trade">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editLegacyPnl}
                            onChange={(e) => {
                              setEditLegacyPnl(e.target.value);
                              if (editError) setEditError(null);
                            }}
                            placeholder="e.g. 150.00"
                            disabled={isSavingEdit}
                            required
                            className="field num pr-20"
                          />
                        </Field>
                        <span className="absolute right-0 top-[1.6875rem] h-10">
                          <LossToggle
                            value={editLegacyPnl}
                            disabled={isSavingEdit}
                            onChange={setEditLegacyPnl}
                          />
                        </span>
                      </div>

                      <Field label="Symbol (optional)">
                        <input
                          type="text"
                          maxLength={50}
                          value={editLegacySymbol}
                          onChange={(e) => setEditLegacySymbol(e.target.value)}
                          placeholder="e.g. BTCUSD"
                          disabled={isSavingEdit}
                          className="field uppercase placeholder:normal-case"
                        />
                      </Field>
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={cancelEdit} disabled={isSavingEdit}>
                      Cancel
                    </Button>
                    <Button type="submit" variant="primary" isLoading={isSavingEdit}>
                      Save Changes
                    </Button>
                  </div>
                </form>
              ) : (
                <section aria-label="Outcome">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-lg font-semibold text-ink">{trade.symbol || 'No symbol'}</span>
                    {trade.trade_type && <SideBadge tradeType={trade.trade_type} />}
                    <ResultBadge result={trade.result} />
                  </div>
                  <p className="mt-1 text-5xl font-bold leading-none tracking-tight">
                    <Pnl value={trade.net_pnl} />
                  </p>
                  <p className="mt-3 text-sm text-muted">
                    {trade.source === 'MANUAL' ? 'Logged by hand' : 'Imported'}
                    {trade.strategy && (
                      <>
                        {' with strategy '}
                        <StrategyChip strategy={trade.strategy} />
                      </>
                    )}
                  </p>
                </section>
              )}

              {!isEditing && (
              <>
              <section aria-labelledby="trade-execution-heading">
                <h3 id="trade-execution-heading" className="mb-3 text-base font-semibold text-ink">
                  Execution
                </h3>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  {executionFacts.map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-muted">{label}</dt>
                      <dd className="num font-medium text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                {costs.length > 0 && (
                  <dl className="mt-5 divide-y divide-rule border-y border-rule text-sm">
                    {costs.map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-4 py-2">
                        <dt className="text-muted">{label}</dt>
                        <dd className="num font-medium text-ink">{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </section>

              <section aria-labelledby="trade-review-heading" className="space-y-4">
                <h3 id="trade-review-heading" className="text-base font-semibold text-ink">
                  Review
                </h3>

                <Field label="Note">
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Write anything about this trade"
                    className="field"
                  />
                </Field>

                <div role="group" aria-labelledby="trade-rating-label">
                  <span id="trade-rating-label" className="block text-sm font-medium text-ink">
                    How well did you follow the plan?
                  </span>
                  <div className="-ml-2 flex items-center">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`${star} out of 5`}
                        aria-pressed={rating === star}
                        onClick={() => setRating(rating === star ? null : star)}
                        className="flex size-10 items-center justify-center rounded-lg transition-colors hover:bg-hover"
                      >
                        <Star
                          className={`size-6 ${rating && rating >= star ? 'fill-mark text-warn' : 'text-muted'}`}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                    <span className="num ml-2 text-sm text-muted">{rating ? `${rating} of 5` : 'Not rated'}</span>
                  </div>
                </div>

                <Field label="Mistake">
                  <select
                    value={mistakeCategory}
                    onChange={(e) => setMistakeCategory(e.target.value)}
                    className="field"
                  >
                    {MISTAKE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </Field>

                <div role="group" aria-labelledby="trade-tags-label">
                  <span id="trade-tags-label" className="mb-1.5 block text-sm font-medium text-ink">
                    Tags
                  </span>
                  {accountTags.length === 0 ? (
                    <p className="text-sm text-muted">No tags in this book yet. Add them under Settings, then Tags.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {accountTags.map((tag) => {
                        const isSelected = selectedTagIds.includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => toggleTag(tag.id)}
                            className={`flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${
                              isSelected
                                ? 'bg-accent text-white'
                                : 'bg-fill text-ink-2 hover:bg-fill-hover'
                            }`}
                          >
                            <span
                              className="size-2.5 rounded-full"
                              style={{ backgroundColor: tag.color }}
                              aria-hidden="true"
                            />
                            <span>{tag.name}</span>
                            {isSelected && <Check className="size-4" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
              </>
              )}
            </div>
          )}

          {!isEditing && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-rule px-5 py-3">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSaveAnnotations}
              isLoading={updateAnnotationMutation.isPending}
              disabled={isLoading}
            >
              {updateAnnotationMutation.isPending ? 'Saving...' : 'Save review'}
            </Button>
          </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        dismissDisabled={deleteTradeMutation.isPending}
        title="Delete Trade"
        maxWidth="md"
      >
        <p className="font-medium text-ink">
          Are you sure you want to delete Trade #{trade?.ticket || '...'}?
        </p>
        <p className="mt-1.5 text-sm text-ink-2">
          Its notes and tags go with it, and your totals are recalculated. This action cannot be undone.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => setShowDeleteModal(false)}
            disabled={deleteTradeMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => deleteTradeMutation.mutate()}
            isLoading={deleteTradeMutation.isPending}
          >
            Delete Permanently
          </Button>
        </div>
      </Modal>
    </>
  );
};
