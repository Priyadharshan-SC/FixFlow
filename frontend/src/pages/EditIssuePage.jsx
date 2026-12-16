import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getIssueByIdApi, updateIssueApi } from '../api/issues.api.js';
import { IssueForm } from '../components/issues/IssueForm.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { extractApiError, isRequestCanceled } from '../utils/errors.js';
import { canEditIssue, canEditIssuePriority } from '../utils/permissions.js';
import { OBJECT_ID_REGEX } from '../utils/validation.js';

export function EditIssuePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [serverError, setServerError] = useState('');
  const [externalFieldErrors, setExternalFieldErrors] = useState({});
  const [conflictDetected, setConflictDetected] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isValidId = Boolean(id && OBJECT_ID_REGEX.test(id));

  const fetchIssue = useCallback(
    async (signal) => {
      if (!isValidId) {
        setLoadError('Invalid issue identifier.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setLoadError('');
      setConflictDetected(false);
      setServerError('');
      try {
        const fetched = await getIssueByIdApi(id, { signal });
        if (signal?.aborted) return;
        setIssue(fetched);
      } catch (err) {
        if (isRequestCanceled(err)) return;
        setLoadError(extractApiError(err, 'Unable to load issue').message);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [id, isValidId],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchIssue(controller.signal);
    return () => controller.abort();
  }, [fetchIssue]);

  const handleSubmit = async (payload) => {
    if (!issue) return;
    setIsSubmitting(true);
    setServerError('');
    setExternalFieldErrors({});
    setConflictDetected(false);

    try {
      const updated = await updateIssueApi(issue.id, payload);
      showToast({
        variant: 'success',
        title: 'Issue updated',
        message: `${updated.issueId} changes saved.`,
      });
      navigate(`/issues/${updated.id}`, { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err, 'Failed to update issue');
      setServerError(apiErr.message);
      setExternalFieldErrors(apiErr.fieldErrors);
      if (apiErr.status === 409) {
        setConflictDetected(true);
      }
      showToast({ variant: 'error', message: apiErr.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-80 w-full rounded-lg" />
      </div>
    );
  }

  if (loadError || !issue) {
    return (
      <div className="max-w-3xl space-y-4">
        <Link
          to="/issues"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to issues
        </Link>
        <ErrorState
          title="Issue unavailable"
          message={loadError || 'Issue not found.'}
          onRetry={isValidId ? () => fetchIssue() : undefined}
        />
      </div>
    );
  }

  if (!canEditIssue(issue, user)) {
    return (
      <div className="max-w-3xl space-y-4">
        <Link
          to={`/issues/${issue.id}`}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to {issue.issueId}
        </Link>
        <ErrorState
          title="Permission denied"
          message="Developers can only edit title and description on open issues they reported."
          action={
            <Link to={`/issues/${issue.id}`}>
              <Button variant="secondary" size="sm">
                Return to issue
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const allowPriorityChange = canEditIssuePriority(issue, user);

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <Link
          to={`/issues/${issue.id}`}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to {issue.issueId}
        </Link>
        <h2 className="mt-2 text-lg font-semibold text-[var(--ff-text)]">
          Edit {issue.issueId}
        </h2>
        <p className="mt-1 text-xs text-[var(--ff-text-secondary)]">
          Update issue details carefully. Changes are recorded in the issue activity timeline.
        </p>
      </div>

      {conflictDetected && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-300"
        >
          <span>
            This issue changed concurrently while you were editing it. Reload the latest version to
            review its current status and details.
          </span>
          <Button variant="secondary" size="xs" onClick={() => fetchIssue()}>
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            Reload latest issue
          </Button>
        </div>
      )}

      <div className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-5 sm:p-6">
        <IssueForm
          key={`${issue.id}-${issue.updatedAt}`}
          initialValues={{
            title: issue.title,
            description: issue.description,
            priority: issue.priority,
          }}
          allowPriorityChange={allowPriorityChange}
          priorityNote={
            allowPriorityChange
              ? ''
              : 'Priority cannot be modified by developers after issue creation.'
          }
          submitLabel="Save changes"
          submittingLabel="Saving…"
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/issues/${issue.id}`)}
          serverError={serverError}
          externalFieldErrors={externalFieldErrors}
          isSubmitting={isSubmitting}
        />
      </div>
    </div>
  );
}
