import React from 'react';

export const Skeleton: React.FC<{
  className?: string;
}> = ({ className = 'h-4 w-full' }) => (
  <div className={`animate-pulse rounded bg-[#1A2234] ${className}`} />
);

export const CardSkeleton: React.FC<{ className?: string }> = ({ className = 'h-32' }) => (
  <div className={`rounded-xl border border-[#1E2638] bg-[#0F1420]/80 p-5 ${className}`}>
    <div className="flex justify-between items-center mb-4">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-5 w-12" />
    </div>
    <Skeleton className="h-8 w-36 mb-2" />
    <Skeleton className="h-3 w-20" />
  </div>
);
