import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '../../stores/useToastStore';

const TONES = {
  success: { Icon: CheckCircle2, className: 'text-gain' },
  error: { Icon: AlertCircle, className: 'text-loss' },
  warning: { Icon: AlertTriangle, className: 'text-warn' },
  info: { Icon: Info, className: 'text-link' },
};

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToastStore();

  return (
    <div
      className="pointer-events-none fixed inset-x-4 bottom-20 md:bottom-4 z-[60] flex flex-col gap-2 sm:left-auto sm:w-96"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const { Icon, className } = TONES[toast.type as keyof typeof TONES] ?? TONES.info;
        return (
          <div
            key={toast.id}
            className="enter-rise pointer-events-auto flex items-start gap-3 glass rounded-xl p-3.5"
            role={toast.type === 'error' ? 'alert' : 'status'}
          >
            <Icon className={`mt-0.5 size-5 shrink-0 ${className}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-ink">{toast.title}</div>
              {toast.description && (
                <div className="mt-0.5 break-words text-sm text-muted">{toast.description}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="-m-1 rounded-md p-1.5 text-muted transition-colors hover:bg-hover hover:text-ink"
              aria-label="Close notification"
            >
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
