import React from 'react';

interface SkeletonProps {
  className?: string;
  /** Says what is on its way. For a block with no heading of its own. */
  label?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = 'h-4 w-full', label }) =>
  label ? (
    <div role="status" className={`relative flex items-center justify-center ${className}`}>
      <span className="absolute inset-0 animate-pulse rounded-[inherit] bg-rule" aria-hidden="true" />
      <span className="relative text-sm text-ink-2">{label}</span>
    </div>
  ) : (
    <div className={`animate-pulse rounded-md bg-rule ${className}`} />
  );
