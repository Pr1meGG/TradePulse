import React from 'react';

export const PageHeader: React.FC<{
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ title, description, children }) => (
  <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3">
    <div className="min-w-0">
      <h1 className="text-2xl font-semibold leading-tight tracking-tight text-ink">{title}</h1>
      {description && <p className="mt-0.5 max-w-[80ch] text-sm text-muted">{description}</p>}
    </div>
    {children}
  </header>
);
