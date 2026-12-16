import { getInitials } from '../../utils/formatters.js';

const SIZES = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-6 h-6 text-[11px]',
  md: 'w-8 h-8 text-xs',
  lg: 'w-12 h-12 text-base',
};

export function Avatar({ name, role, size = 'sm', className = '' }) {
  const isAdmin = role === 'admin';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full font-semibold shrink-0 border ${
        isAdmin
          ? 'bg-[var(--ff-accent-subtle)] text-[var(--ff-accent)] border-[var(--ff-accent)]/30'
          : 'bg-[var(--ff-elevated)] text-[var(--ff-text-secondary)] border-[var(--ff-border)]'
      } ${SIZES[size] ?? SIZES.sm} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
