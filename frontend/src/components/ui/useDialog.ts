import { type RefObject, useEffect } from 'react';

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

interface DialogOptions {
  isOpen: boolean;
  onClose: () => void;
  manageFocus?: boolean;
  dismissDisabled?: boolean;
}

/** Shared modal behaviour: Escape, scroll lock, focus trap, and focus return. */
export function useDialog(
  panelRef: RefObject<HTMLElement | null>,
  { isOpen, onClose, manageFocus = true, dismissDisabled = false }: DialogOptions,
) {
  useEffect(() => {
    if (!isOpen || !manageFocus) return;
    const opener = document.activeElement;
    const panel = panelRef.current;
    (panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel)?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [isOpen, manageFocus, panelRef]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dismissDisabled) onClose();
      const panel = panelRef.current;
      if (e.key !== 'Tab' || !manageFocus || !panel) return;

      const focusable = panel.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const outside = active === panel || !panel.contains(active);
      if (!first) {
        e.preventDefault();
        panel.focus();
      } else if (outside || active === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dismissDisabled, isOpen, manageFocus, onClose, panelRef]);
}
