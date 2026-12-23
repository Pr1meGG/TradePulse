import React from 'react';

/** A labelled control. The hint sits outside the label so it is not read as its name. */
export const Field: React.FC<{
  label: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
}> = ({ label, hint, children }) => (
  <div className="min-w-0">
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
    </label>
    {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
  </div>
);
