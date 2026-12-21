import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusCircle, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { analyticsApi } from '../../api/analyticsApi';
import { tagsApi } from '../../api/tagsApi';
import { tradesApi } from '../../api/tradesApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { useToastStore } from '../../stores/useToastStore';
import type { ManualTradeCreate } from '../../types/trade';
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
    setFieldErrors({});
    setFormError(null);
  };

  const createMutation = useMutation({
    mutationFn: ({ payload }: SubmitVariables) => tradesApi.createManualTrade(payload),
    onSuccess: (_trade, variables) => {
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      addToast({
        title: 'Trade registered successfully',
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
      setFormError('Please select a trading account first.');
      return;
    }

    const validation = validateManualTradeForm(values);
    if (!validation.payload) {
      setFieldErrors(validation.errors);
      setFormError(validation.error || 'Please check the highlighted fields.');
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
      maxWidth="md"
      dismissDisabled={isSubmitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#1E2638] bg-[#0A0E17] px-3 py-1.5 text-xs">
          <span className="text-slate-300 font-medium tabular-nums">
            {summary ? `${manualCount} / 100 manual trades entered` : '— / 100 manual trades entered'}
          </span>
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#1E2638]" aria-hidden="true">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all duration-300"
              style={{
                width: `${summary ? Math.min(100, Math.max(0, (manualCount / 100) * 100)) : 0}%`,
              }}
            />
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 text-xs flex items-center justify-between gap-2"
          >
            <span>{formError}</span>
            <button
              type="button"
              onClick={() => setFormError(null)}
              aria-label="Dismiss error"
              className="text-rose-400 hover:text-rose-300 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <ManualTradeFields
          values={values}
          strategyOptions={strategyOptions}
          errors={fieldErrors}
          disabled={isSubmitting}
          symbolInputRef={symbolInputRef}
          onChange={handleFieldChange}
        />

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2.5 border-t border-[#1E2638]">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => submitTrade(true)}
            isLoading={pendingAction === 'next'}
            disabled={isSubmitting}
          >
            Save &amp; add next
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={pendingAction === 'close'}
            disabled={isSubmitting}
            leftIcon={<PlusCircle className="w-4 h-4" />}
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
