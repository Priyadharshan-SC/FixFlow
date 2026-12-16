import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext.jsx';

const VARIANT_STYLES = {
  success: 'border-emerald-500/35 text-emerald-400',
  error: 'border-red-500/35 text-red-400',
  info: 'border-[var(--ff-accent)]/40 text-[var(--ff-accent)]',
};

function ToastIcon({ variant }) {
  if (variant === 'success') return <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />;
  if (variant === 'error') return <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />;
  return <Info className="w-4 h-4 shrink-0" aria-hidden="true" />;
}

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-lg bg-[var(--ff-elevated)] border ${
            VARIANT_STYLES[toast.variant] ?? VARIANT_STYLES.info
          } shadow-lg`}
        >
          <div className="mt-0.5">
            <ToastIcon variant={toast.variant} />
          </div>
          <div className="flex-1 min-w-0">
            {toast.title && (
              <p className="text-xs font-semibold text-[var(--ff-text)]">{toast.title}</p>
            )}
            <p className="text-xs text-[var(--ff-text-secondary)] break-words">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="p-0.5 rounded text-[var(--ff-text-muted)] hover:text-[var(--ff-text)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
