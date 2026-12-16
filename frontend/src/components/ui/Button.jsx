import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-[var(--ff-primary)] text-white hover:bg-[var(--ff-accent-hover)] border border-transparent',
  secondary:
    'bg-[var(--ff-elevated)] text-[var(--ff-text)] hover:border-[var(--ff-border-strong)] border border-[var(--ff-border)]',
  ghost:
    'bg-transparent text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)] border border-transparent',
  danger:
    'bg-red-600 text-white hover:bg-red-500 border border-transparent',
  dangerOutline:
    'bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/30',
};

const SIZES = {
  xs: 'h-7 px-2.5 text-xs gap-1.5 rounded-md',
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-md',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-md',
  lg: 'h-10 px-4 text-sm gap-2 rounded-lg',
};

export function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant] ?? VARIANTS.primary} ${SIZES[size] ?? SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
