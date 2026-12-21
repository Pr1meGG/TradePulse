import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?:
    | 'profit'
    | 'loss'
    | 'neutral'
    | 'blue'
    | 'purple'
    | 'outline'
    | 'green'
    | 'red'
    | 'yellow'
    | 'emerald'
    | 'rose'
    | 'amber';
  size?: 'sm' | 'md';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
  className = '',
}) => {
  let sizeStyles = 'px-2 py-0.5 text-xs';
  if (size === 'sm') sizeStyles = 'px-1.5 py-0.2 text-[10px]';

  let variantStyles = 'bg-slate-800 text-slate-300 border border-slate-700';
  if (variant === 'profit' || variant === 'green' || variant === 'emerald') {
    variantStyles = 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
  } else if (variant === 'loss' || variant === 'red' || variant === 'rose') {
    variantStyles = 'bg-rose-500/15 text-rose-400 border border-rose-500/30';
  } else if (variant === 'yellow' || variant === 'amber') {
    variantStyles = 'bg-amber-500/15 text-amber-400 border border-amber-500/30';
  } else if (variant === 'blue') {
    variantStyles = 'bg-blue-500/15 text-blue-400 border border-blue-500/30';
  } else if (variant === 'purple') {
    variantStyles = 'bg-purple-500/15 text-purple-400 border border-purple-500/30';
  } else if (variant === 'outline') {
    variantStyles = 'bg-transparent text-slate-400 border border-slate-700';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 font-medium rounded-md tracking-tight ${sizeStyles} ${variantStyles} ${className}`}
    >
      {children}
    </span>
  );
};
