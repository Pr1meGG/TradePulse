import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'success';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'secondary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  ...props
}) => {
  let sizeStyles = 'px-3.5 py-1.5 text-xs font-medium';
  if (size === 'sm') sizeStyles = 'px-2.5 py-1 text-xs font-medium';
  if (size === 'lg') sizeStyles = 'px-5 py-2.5 text-sm font-semibold';

  let variantStyles = 'bg-[#1E2638] text-slate-200 hover:bg-[#2A364F] hover:text-white border border-[#2A364F]';
  if (variant === 'primary') {
    variantStyles = 'bg-blue-600 text-white hover:bg-blue-500 border border-blue-500 shadow-sm shadow-blue-500/20';
  } else if (variant === 'success') {
    variantStyles = 'bg-emerald-600 text-white hover:bg-emerald-500 border border-emerald-500 shadow-sm shadow-emerald-500/20';
  } else if (variant === 'outline') {
    variantStyles = 'bg-transparent text-slate-300 hover:bg-slate-800/60 border border-slate-700';
  } else if (variant === 'danger') {
    variantStyles = 'bg-rose-600/20 text-rose-300 hover:bg-rose-600 hover:text-white border border-rose-500/40';
  } else if (variant === 'ghost') {
    variantStyles = 'bg-transparent text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent';
  }

  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B11] disabled:opacity-50 disabled:cursor-not-allowed ${sizeStyles} ${variantStyles} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <svg
          className="animate-spin h-3.5 w-3.5 text-current"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          ></circle>
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          ></path>
        </svg>
      ) : (
        leftIcon
      )}
      {children}
      {!isLoading && rightIcon}
    </button>
  );
};
