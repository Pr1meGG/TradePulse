import React, { useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useDialog } from './useDialog';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  manageFocus?: boolean;
  dismissDisabled?: boolean;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  manageFocus = true,
  dismissDisabled = false,
  maxWidth,
  size,
}) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useDialog(panelRef, { isOpen, onClose, manageFocus, dismissDisabled });

  if (!isOpen) return null;

  const chosenWidth = size || maxWidth || 'md';
  let widthClass = 'max-w-md';
  if (chosenWidth === 'sm') widthClass = 'max-w-sm';
  if (chosenWidth === 'lg') widthClass = 'max-w-lg';
  if (chosenWidth === 'xl') widthClass = 'max-w-xl';
  if (chosenWidth === '2xl') widthClass = 'max-w-2xl';
  if (chosenWidth === '4xl') widthClass = 'max-w-4xl';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="enter-fade fixed inset-0 bg-scrim backdrop-blur-[2px]"
        // A stray click must not throw away what was typed.
        onClick={() => {
          if (!dismissDisabled && panelRef.current?.dataset.typed === undefined) onClose();
        }}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        onInput={(event) => {
          event.currentTarget.dataset.typed = '';
        }}
        tabIndex={manageFocus ? -1 : undefined}
        className={`enter-rise relative z-10 flex max-h-[92dvh] w-full flex-col glass rounded-t-[22px] outline-none sm:rounded-[22px] ${widthClass}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-5 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="break-words text-xl font-semibold leading-tight text-ink">
              {title}
            </h2>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={dismissDisabled}
            className="relative -mr-1 -mt-0.5 flex after:absolute after:-inset-1.5 size-8 shrink-0 items-center justify-center rounded-lg bg-fill text-muted transition-colors hover:bg-fill-hover hover:text-ink disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="size-4" strokeWidth={2.5} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-1 sm:px-6 sm:pb-6">{children}</div>
        {footer && <div className="shrink-0 border-t border-rule px-5 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>
  );
};
