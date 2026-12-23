import React from 'react';
import { LoaderCircle } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const SIZES = {
  sm: 'min-h-9 px-3 text-sm',
  md: 'min-h-10 px-4 text-sm',
  lg: 'min-h-12 px-5 text-base',
};

const VARIANTS = {
  primary: 'bg-accent text-white shadow-(--button-shadow) hover:bg-accent-hover',
  secondary: 'bg-fill text-ink hover:bg-fill-hover',
  outline: 'bg-fill text-link hover:bg-fill-hover',
  danger: 'bg-loss-soft text-loss hover:bg-(--loss-fill) hover:text-white',
  ghost: 'text-link hover:bg-fill',
};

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
}) => (
  <button
    className={`inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-[background-color,color,scale] duration-200 ease-spring active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50 ${SIZES[size]} ${VARIANTS[variant]} ${className}`}
    disabled={disabled || isLoading}
    {...props}
  >
    {isLoading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : leftIcon}
    {children}
    {!isLoading && rightIcon}
  </button>
);
