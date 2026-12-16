import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button.jsx';

export function ErrorState({
  title = 'Something went wrong',
  message = 'Unable to load this data right now.',
  onRetry,
  action,
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center text-center py-10 px-6 rounded-lg border border-red-500/25 bg-red-500/5 ${className}`}
    >
      <div className="w-10 h-10 rounded-full bg-red-500/12 border border-red-500/25 flex items-center justify-center text-red-400 mb-3">
        <AlertCircle className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--ff-text)]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[var(--ff-text-secondary)]">{message}</p>
      {(onRetry || action) && (
        <div className="mt-4 flex items-center gap-2">
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Retry
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
