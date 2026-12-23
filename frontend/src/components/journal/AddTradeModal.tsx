import React, { useCallback, useId, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { analyticsApi } from '../../api/analyticsApi';
import { tagsApi } from '../../api/tagsApi';
import { tradesApi } from '../../api/tradesApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { useToastStore } from '../../stores/useToastStore';
import type { ManualTradeCreate } from '../../types/trade';
import { HabitPicker } from '../habits/HabitPicker';
import { ManualTradeFields } from './manualTradeForm';
import {
  buildStrategyOptions,
  extractApiErrorMessage,
  INITIAL_MANUAL_TRADE_VALUES,
  type ManualTradeFieldErrors,
  type ManualTradeFormValues,
  validateManualTradeForm,
} from './manualTradeHelpers';

interface SubmitVariables {
  payload: ManualTradeCreate;
  addNext: boolean;
}

interface AddTradeModalContentProps {
  accountId: string | null;
  onCloseModal: () => void;
}

const AddTradeModalContent: React.FC<AddTradeModalContentProps> = ({
  accountId,
  onCloseModal,
}) => {
  const queryClient = useQueryClient();
  const { addToast } = useToastStore();

  const [values, setValues] = useState<ManualTradeFormValues>(INITIAL_MANUAL_TRADE_VALUES);
  const [note, setNote] = useState('');
  const noteId = useId();
  const [habitIds, setHabitIds] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<ManualTradeFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'close' | 'next' | null>(null);

  const symbolInputRef = useRef<HTMLInputElement>(null);
  const isMountedRef = useRef<boolean>(false);
  const submitLockRef = useRef<boolean>(false);
  const focusFrameRef = useRef<number | null>(null);

  const focusSymbol = useCallback(() => {
    if (focusFrameRef.current !== null) {
      cancelAnimationFrame(focusFrameRef.current);
    }
    focusFrameRef.current = requestAnimationFrame(() => {
      focusFrameRef.current = null;
      if (isMountedRef.current) {
        symbolInputRef.current?.focus();
      }
    });
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    focusSymbol();
    return () => {
      isMountedRef.current = false;
      if (focusFrameRef.current !== null) {
        cancelAnimationFrame(focusFrameRef.current);
        focusFrameRef.current = null;
      }
    };
  }, [focusSymbol]);

  const { data: summary } = useQuery({
    queryKey: ['analytics', 'summary', accountId],
    queryFn: () => (accountId ? analyticsApi.getSummary(accountId) : null),
    enabled: Boolean(accountId),
  });

  const { data: accountTags = [] } = useQuery({
    queryKey: ['tags', accountId],
    queryFn: () => (accountId ? tagsApi.getTags(accountId) : []),
    enabled: Boolean(accountId),
  });

  const strategyOptions = useMemo(
    () => buildStrategyOptions(accountTags, summary?.strategies || []),
    [accountTags, summary?.strategies]
  );

  const resetForm = () => {
    setValues(INITIAL_MANUAL_TRADE_VALUES);
    setNote('');
    setHabitIds([]);
    setFieldErrors({});
    setFormError(null);
  };

  const createMutation = useMutation({
    mutationFn: ({ payload }: SubmitVariables) => tradesApi.createManualTrade(payload),
    onSuccess: (_trade, variables) => {
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      addToast({
        title: 'Trade added',
        type: 'success',
      });

      if (!isMountedRef.current) return;

      submitLockRef.current = false;
      setPendingAction(null);

      if (variables.addNext) {
        resetForm();
        focusSymbol();
      } else {
        resetForm();
        onCloseModal();
      }
    },
    onError: (err: unknown) => {
      if (!isMountedRef.current) return;

      submitLockRef.current = false;
      setPendingAction(null);
      setFormError(extractApiErrorMessage(err, 'Failed to save trade'));
    },
  });

  const isSubmitting = pendingAction !== null;

  const handleClose = () => {
    if (submitLockRef.current || isSubmitting) return;
    resetForm();
    onCloseModal();
  };

  const handleFieldChange = <K extends keyof ManualTradeFormValues>(
    field: K,
    value: ManualTradeFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    const errorKey: keyof ManualTradeFieldErrors =
      field === 'customStrategy' ? 'strategy' : field;
    if (fieldErrors[errorKey]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
    }
    if (formError) setFormError(null);
  };

  const submitTrade = (addNext: boolean) => {
    if (submitLockRef.current) return;

    if (!accountId) {
      setFormError('Create a trading book first.');
      return;
    }

    const validation = validateManualTradeForm(values);
    if (!validation.payload) {
      setFieldErrors(validation.errors);
      setFormError(validation.error || 'Check the fields marked in red.');
      return;
    }

    setFieldErrors({});
    setFormError(null);
    submitLockRef.current = true;
    setPendingAction(addNext ? 'next' : 'close');

    const payload: ManualTradeCreate = {
      account_id: accountId,
      symbol: validation.payload.symbol,
      trade_type: validation.payload.trade_type,
      quantity: validation.payload.quantity,
      net_pnl: validation.payload.net_pnl,
      strategy: validation.payload.strategy,
      result: validation.payload.result,
      ...(note.trim() && { logic: note.trim() }),
      ...(habitIds.length > 0 && { tag_ids: habitIds }),
    };

    createMutation.mutate({ payload, addNext });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitTrade(false);
  };

  const manualCount = summary?.manual_trade_count ?? 0;

  return (
    <Modal
      isOpen
      onClose={handleClose}
      title="Register Trade"
      maxWidth="lg"
      dismissDisabled={isSubmitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="flex items-center gap-3 text-sm text-muted">
          <span className="num shrink-0">
            {summary ? `${manualCount} / 100 manual trades entered` : '— / 100 manual trades entered'}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover" aria-hidden="true">
            <div
              className="h-full rounded-full bg-mark"
              style={{ width: `${Math.min(100, Math.max(0, manualCount))}%` }}
            />
          </div>
        </div>

        {formError && (
          <Notice tone="loss" role="alert" onDismiss={() => setFormError(null)}>
            {formError}
          </Notice>
        )}

        <ManualTradeFields
          values={values}
          strategyOptions={strategyOptions}
          errors={fieldErrors}
          disabled={isSubmitting}
          symbolInputRef={symbolInputRef}
          onChange={handleFieldChange}
        />

        <div>
          <label htmlFor={noteId} className="mb-1.5 block text-sm font-medium text-ink">
            Note <span className="font-normal text-muted">(optional)</span>
          </label>
          {/* One line that grows as he writes. */}
          <textarea
            id={noteId}
            name="note"
            rows={1}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Write anything about this trade"
            disabled={isSubmitting}
            className="field field-sizing-content max-h-40 resize-none"
          />
        </div>

        <HabitPicker
          accountId={accountId}
          selected={habitIds}
          onChange={setHabitIds}
          note={note}
          disabled={isSubmitting}
        />

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => submitTrade(true)}
            isLoading={pendingAction === 'next'}
            disabled={isSubmitting}
          >
            Save &amp; add next
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={pendingAction === 'close'}
            disabled={isSubmitting}
          >
            Save Trade
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export const AddTradeModal: React.FC = () => {
  const { selectedAccountId, isAddTradeModalOpen, setAddTradeModalOpen } = useAccountStore();

  if (!isAddTradeModalOpen) return null;

  return (
    <AddTradeModalContent
      key={selectedAccountId ?? 'no-account'}
      accountId={selectedAccountId}
      onCloseModal={() => setAddTradeModalOpen(false)}
    />
  );
};
