import { useId, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import {
  ISSUE_LIMITS,
  ISSUE_PRIORITIES,
  ISSUE_PRIORITY_META,
} from '../../constants/issue.constants.js';
import { validateIssueForm } from '../../utils/validation.js';
import { Button } from '../ui/Button.jsx';
import { Input } from '../ui/Input.jsx';
import { Select } from '../ui/Select.jsx';

export function IssueForm({
  initialValues = { title: '', description: '', priority: 'medium' },
  allowPriorityChange = true,
  priorityNote = '',
  submitLabel = 'Create issue',
  submittingLabel = 'Saving…',
  onSubmit,
  onCancel,
  serverError = '',
  externalFieldErrors = {},
  isSubmitting = false,
}) {
  const [title, setTitle] = useState(initialValues.title ?? '');
  const [description, setDescription] = useState(initialValues.description ?? '');
  const [priority, setPriority] = useState(initialValues.priority ?? 'medium');
  const [fieldErrors, setFieldErrors] = useState({});
  const descId = useId();
  const descErrorId = `${descId}-error`;

  const mergedErrors = { ...externalFieldErrors, ...fieldErrors };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const validationErrors = validateIssueForm({ title, description });
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
    };
    if (allowPriorityChange) {
      payload.priority = priority;
    }

    await onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-400"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      <Input
        label="Title"
        name="title"
        required
        maxLength={ISSUE_LIMITS.TITLE_MAX}
        placeholder="Brief, clear summary of the issue"
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          setFieldErrors((prev) => ({ ...prev, title: '' }));
        }}
        hint={`${title.trim().length}/${ISSUE_LIMITS.TITLE_MAX} characters (minimum ${ISSUE_LIMITS.TITLE_MIN})`}
        error={mergedErrors.title}
      />

      <div className="space-y-1.5">
        <label
          htmlFor={descId}
          className="block text-xs font-medium text-[var(--ff-text-secondary)]"
        >
          Description <span className="text-[var(--ff-error)]">*</span>
        </label>
        <textarea
          id={descId}
          name="description"
          rows={6}
          maxLength={ISSUE_LIMITS.DESCRIPTION_MAX}
          aria-invalid={Boolean(mergedErrors.description)}
          aria-describedby={mergedErrors.description ? descErrorId : undefined}
          placeholder="Steps to reproduce, expected vs. actual behavior, and impacted environment…"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            setFieldErrors((prev) => ({ ...prev, description: '' }));
          }}
          className={`w-full p-3 text-sm rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] placeholder:text-[var(--ff-text-muted)] border transition-colors resize-y ${
            mergedErrors.description
              ? 'border-[var(--ff-error)]'
              : 'border-[var(--ff-border)] focus:border-[var(--ff-accent)]'
          }`}
        />
        <div className="flex items-center justify-between gap-2 text-xs">
          {mergedErrors.description ? (
            <p id={descErrorId} role="alert" className="text-[var(--ff-error)]">
              {mergedErrors.description}
            </p>
          ) : (
            <span className="text-[var(--ff-text-muted)]">
              Plain text only ({ISSUE_LIMITS.DESCRIPTION_MIN}–{ISSUE_LIMITS.DESCRIPTION_MAX} chars)
            </span>
          )}
          <span className="text-[var(--ff-text-muted)] font-mono">
            {description.trim().length}/{ISSUE_LIMITS.DESCRIPTION_MAX}
          </span>
        </div>
      </div>

      <div className="space-y-1.5 max-w-xs">
        <Select
          label="Priority"
          name="priority"
          disabled={!allowPriorityChange}
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          options={ISSUE_PRIORITIES.map((p) => ({
            value: p,
            label: ISSUE_PRIORITY_META[p].label,
          }))}
          error={mergedErrors.priority}
        />
        {priorityNote && (
          <p className="text-xs text-[var(--ff-text-muted)]">{priorityNote}</p>
        )}
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--ff-border)]">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={isSubmitting}>
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
