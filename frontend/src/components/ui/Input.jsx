import { useId } from 'react';

export function Input({
  label,
  id,
  error,
  hint,
  rightElement,
  className = '',
  inputClassName = '',
  required = false,
  ...props
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = error ? `${inputId}-error` : undefined;
  const hintId = hint ? `${inputId}-hint` : undefined;

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-[var(--ff-text-secondary)]"
        >
          {label}
          {required && <span className="text-[var(--ff-error)] ml-0.5">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={[errorId, hintId].filter(Boolean).join(' ') || undefined}
          className={`w-full h-9 px-3 text-sm rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] placeholder:text-[var(--ff-text-muted)] border transition-colors ${
            error
              ? 'border-[var(--ff-error)] focus:border-[var(--ff-error)]'
              : 'border-[var(--ff-border)] focus:border-[var(--ff-accent)]'
          } ${rightElement ? 'pr-9' : ''} ${inputClassName}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2">{rightElement}</div>
        )}
      </div>
      {error && (
        <p id={errorId} className="text-xs text-[var(--ff-error)]" role="alert">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={hintId} className="text-xs text-[var(--ff-text-muted)]">
          {hint}
        </p>
      )}
    </div>
  );
}
