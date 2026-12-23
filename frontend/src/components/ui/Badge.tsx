import React from 'react';

type BadgeVariant = 'info' | 'gain' | 'loss' | 'warn' | 'accent' | 'neutral' | 'outline';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const VARIANTS: Record<BadgeVariant, string> = {
  gain: 'bg-gain-soft text-gain',
  loss: 'bg-loss-soft text-loss',
  warn: 'bg-warn-soft text-warn',
  info: 'bg-mark-soft text-mark',
  accent: 'bg-accent-soft text-link',
  neutral: 'bg-hover text-ink-2',
  outline: 'bg-fill text-ink-2',
};

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ${VARIANTS[variant]} ${className}`}
  >
    {children}
  </span>
);
