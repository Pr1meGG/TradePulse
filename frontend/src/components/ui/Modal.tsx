import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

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
  manageFocus = false,
  dismissDisabled = false,
  maxWidth,
  size,
}) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && manageFocus) panelRef.current?.focus();
  }, [isOpen, manageFocus]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dismissDisabled) onClose();
      const panel = panelRef.current;
      if (e.key !== 'Tab' || !manageFocus || !panel) return;

      const focusable = panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), [tabindex="0"]',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!first) {
        e.preventDefault();
        panel.focus();
      } else if (active === panel || !panel.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if ((!e.shiftKey && active === last) || (e.shiftKey && active === first)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dismissDisabled, isOpen, manageFocus, onClose]);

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0"
        onClick={dismissDisabled ? undefined : onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        tabIndex={manageFocus ? -1 : undefined}
        className={`relative z-10 w-full ${widthClass} rounded-xl border border-[#1E2638] bg-[#0F1420] ${manageFocus ? 'p-4 outline-none sm:p-6' : 'p-6'} shadow-2xl animate-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1E2638] shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="break-words text-base font-semibold text-slate-100">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            disabled={dismissDisabled}
            className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="min-h-0 pt-4 overflow-y-auto flex-1">{children}</div>
        {footer && <div className="mt-4 shrink-0 border-t border-[#1E2638] pt-4">{footer}</div>}
      </div>
    </div>
  );
};
