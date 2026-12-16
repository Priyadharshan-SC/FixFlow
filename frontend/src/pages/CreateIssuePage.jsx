import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { createIssueApi } from '../api/issues.api.js';
import { IssueForm } from '../components/issues/IssueForm.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { extractApiError } from '../utils/errors.js';

export function CreateIssuePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState('');
  const [externalFieldErrors, setExternalFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (payload) => {
    setIsSubmitting(true);
    setServerError('');
    setExternalFieldErrors({});
    try {
      const issue = await createIssueApi(payload);
      showToast({
        variant: 'success',
        title: 'Issue created',
        message: `${issue.issueId} was created cleanly.`,
      });
      navigate(`/issues/${issue.id}`);
    } catch (err) {
      const apiErr = extractApiError(err, 'Failed to create issue');
      setServerError(apiErr.message);
      setExternalFieldErrors(apiErr.fieldErrors);
      showToast({ variant: 'error', message: apiErr.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <Link
          to="/issues"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to issues
        </Link>
        <h2 className="mt-2 text-lg font-semibold text-[var(--ff-text)]">Create a new issue</h2>
        <p className="mt-1 text-xs text-[var(--ff-text-secondary)]">
          New issues start unassigned in Open status. Administrators can assign developers from the
          issue detail view.
        </p>
      </div>

      <div className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-5 sm:p-6">
        <IssueForm
          submitLabel="Create issue"
          submittingLabel="Creating…"
          onSubmit={handleSubmit}
          onCancel={() => navigate('/issues')}
          serverError={serverError}
          externalFieldErrors={externalFieldErrors}
          isSubmitting={isSubmitting}
        />
      </div>
    </div>
  );
}
