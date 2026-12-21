import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  variant?: 'default' | 'surface' | 'bordered';
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  variant = 'default',
  ...props
}) => {
  let baseStyle = 'rounded-xl border border-[#1E2638] p-5 transition-colors';
  if (variant === 'default') {
    baseStyle += ' bg-[#0F1420]/90 backdrop-blur-sm';
  } else if (variant === 'surface') {
    baseStyle += ' bg-[#131B2C]';
  } else if (variant === 'bordered') {
    baseStyle += ' bg-transparent';
  }

  return (
    <div className={`${baseStyle} ${className}`} {...props}>
      {children}
    </div>
  );
};

export const CardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, icon, className = '' }) => (
  <div className={`flex items-center justify-between gap-3 mb-4 ${className}`}>
    <div className="flex items-center gap-2.5">
      {icon && <div className="text-slate-400">{icon}</div>}
      <div>
        <h3 className="text-sm font-semibold text-slate-100 tracking-tight">{title}</h3>
        {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
    </div>
    {action && <div>{action}</div>}
  </div>
);
