import React from 'react';

export const Card: React.FC<React.HTMLAttributes<HTMLElement>> = ({
  children,
  className = '',
  ...props
}) => (
  <section
    className={`min-w-0 card rounded-xl bg-surface p-4 sm:p-5 ${className}`}
    {...props}
  >
    {children}
  </section>
);

export const CardHeader: React.FC<{
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, className = '' }) => (
  <div className={`mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 ${className}`}>
    <div className="min-w-0">
      <h2 className="text-lg font-semibold leading-tight text-ink">{title}</h2>
      {subtitle && <p className="mt-1 max-w-[70ch] text-sm text-muted">{subtitle}</p>}
    </div>
    {action}
  </div>
);
