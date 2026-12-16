import { useId } from 'react';

export function Select({
  label,
  id,
  error,
  options = [],
  className = '',
  selectClassName = '',
  required = false,
  children,
  ...props
}) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-medium text-[var(--ff-text-secondary)]"
        >
          {label}
          {required && <span className="text-[var(--ff-error)] ml-0.5">*</span>}
        </label>
      )}
      <select
        id={selectId}
        aria-invalid={Boolean(error)}
        className={`w-full h-9 px-2.5 text-sm rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] border transition-colors cursor-pointer ${
          error ? 'border-[var(--ff-error)]' : 'border-[var(--ff-border)] focus:border-[var(--ff-accent)]'
        } ${selectClassName}`}
        {...props}
      >
        {children ??
          options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
      </select>
      {error && (
        <p className="text-xs text-[var(--ff-error)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
