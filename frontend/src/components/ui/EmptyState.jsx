import { Inbox } from 'lucide-react';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-10 px-6 rounded-lg border border-dashed border-[var(--ff-border)] bg-[var(--ff-surface)] ${className}`}
    >
      <div className="w-10 h-10 rounded-full bg-[var(--ff-elevated)] border border-[var(--ff-border)] flex items-center justify-center text-[var(--ff-text-muted)] mb-3">
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--ff-text)]">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-xs text-[var(--ff-text-secondary)]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
