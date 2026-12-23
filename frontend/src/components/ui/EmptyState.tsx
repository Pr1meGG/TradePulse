import React from 'react';
import { Plus } from 'lucide-react';
import { useAccountStore } from '../../stores/useAccountStore';
import { Button } from './Button';

/** Five trades waiting to be logged: the product's own tape, still empty. */
const EmptyTape: React.FC = () => (
  <svg width="112" height="56" viewBox="0 0 112 56" aria-hidden="true" className="text-rule-strong">
    <path d="M0 28h112" stroke="currentColor" />
    <path
      d="M10 8h12v20H10zM30 28h12v14H30zM50 14h12v14H50zM70 28h12v20H70z"
      fill="none"
      stroke="currentColor"
      strokeDasharray="3 3"
    />
    <path d="M90 4h12v24H90z" fill="var(--accent)" />
  </svg>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  children?: React.ReactNode;
}> = ({ title, description, children }) => (
  <div className="flex flex-col items-center px-6 py-14 text-center">
    <EmptyTape />
    <h2 className="mt-5 text-xl font-semibold text-ink">{title}</h2>
    <p className="mt-1.5 max-w-[46ch] text-sm text-muted">{description}</p>
    {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
  </div>
);

export const NoAccountState: React.FC<{ description: string }> = ({ description }) => {
  const setCreateAccountModalOpen = useAccountStore((state) => state.setCreateAccountModalOpen);
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <EmptyState title="Create a trading book to begin" description={description}>
        <Button
          variant="primary"
          onClick={() => setCreateAccountModalOpen(true)}
          leftIcon={<Plus className="size-4" aria-hidden="true" />}
        >
          Create trading book
        </Button>
      </EmptyState>
    </div>
  );
};
