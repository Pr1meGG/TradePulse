import React from 'react';
import { X } from 'lucide-react';

const TONES = {
  loss: 'bg-loss-soft text-loss',
  warn: 'bg-warn-soft text-warn',
  info: 'bg-accent-soft text-ink-2',
};

export const Notice: React.FC<{
  tone: keyof typeof TONES;
  title?: string;
  role?: 'alert' | 'status';
  onDismiss?: () => void;
  children: React.ReactNode;
}> = ({ tone, title, role, onDismiss, children }) => (
  <div role={role} className={`flex items-start justify-between gap-3 rounded-lg px-3.5 py-3 text-sm ${TONES[tone]}`}>
    <div className="min-w-0 break-words">
      {title && <h3 className="font-semibold">{title}</h3>}
      {children}
    </div>
    {onDismiss && (
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="-my-1.5 -mr-2 flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-surface"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    )}
  </div>
);
