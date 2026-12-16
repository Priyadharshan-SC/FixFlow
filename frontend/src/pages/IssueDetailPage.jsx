import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Pencil,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  assignIssueApi,
  deleteIssueApi,
  getIssueByIdApi,
  updateIssueStatusApi,
} from '../api/issues.api.js';
import { listDevelopersApi } from '../api/users.api.js';
import { ActivityTimeline } from '../components/activity/ActivityTimeline.jsx';
import { CommentsSection } from '../components/comments/CommentsSection.jsx';
import { Avatar } from '../components/ui/Avatar.jsx';
import { PriorityBadge, StatusBadge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { ISSUE_STATUS_META } from '../constants/issue.constants.js';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { extractApiError, isRequestCanceled } from '../utils/errors.js';
import { extractEntityId, formatDateTime } from '../utils/formatters.js';
import {
  canAssignIssue,
  canDeleteIssue,
  canEditIssue,
  canListDevelopers,
  canUnassignIssue,
  getStatusTransitionOptions,
} from '../utils/permissions.js';
import { OBJECT_ID_REGEX } from '../utils/validation.js';

const STATUS_ACTION_LABELS = {
  in_progress: 'Start work (In Progress)',
  resolved: 'Mark as Resolved',
  open: 'Reopen Issue (Open)',
};

export function IssueDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [developers, setDevelopers] = useState([]);
  const [devsLoaded, setDevsLoaded] = useState(false);
  const [selectedAssigneeId, setSelectedAssigneeId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [transitioningStatus, setTransitioningStatus] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [activityRefreshKey, setActivityRefreshKey] = useState(0);

  const isValidId = Boolean(id && OBJECT_ID_REGEX.test(id));
  const adminCanListDevs = canListDevelopers(user);

  const loadIssue = useCallback(
    async (signal) => {
      if (!isValidId) {
        setLoadError('Invalid issue identifier format.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError('');
      try {
        const fetched = await getIssueByIdApi(id, { signal });
        if (signal?.aborted) return;
        setIssue(fetched);
        setSelectedAssigneeId(extractEntityId(fetched.assignee) ?? '');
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
    loadIssue(controller.signal);
    return () => controller.abort();
  }, [loadIssue]);

  useEffect(() => {
    if (!adminCanListDevs) return undefined;
    const controller = new AbortController();
    listDevelopersApi({ page: 1, limit: 100 }, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setDevelopers(res.developers ?? []);
          setDevsLoaded(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDevsLoaded(true);
        }
      });
    return () => controller.abort();
  }, [adminCanListDevs]);

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!issue || assigning) return;

    const targetId = selectedAssigneeId === '' ? null : selectedAssigneeId;
    const currentId = extractEntityId(issue.assignee) ?? null;
    if (targetId === currentId) {
      return;
    }

    setAssigning(true);
    try {
      const updated = await assignIssueApi(issue.id, targetId);
      setIssue(updated);
      setSelectedAssigneeId(extractEntityId(updated.assignee) ?? '');
      setActivityRefreshKey((k) => k + 1);
      showToast({
        variant: 'success',
        message: updated.assignee
          ? `Assigned to ${updated.assignee.name}.`
          : 'Issue unassigned.',
      });
    } catch (err) {
      const apiErr = extractApiError(err, 'Unable to update assignee');
      showToast({ variant: 'error', message: apiErr.message });
      if (apiErr.status === 409) {
        loadIssue();
      }
    } finally {
      setAssigning(false);
    }
  };

  const handleStatusTransition = async (nextStatus) => {
    if (!issue || transitioningStatus) return;
    setTransitioningStatus(nextStatus);
    try {
      const updated = await updateIssueStatusApi(issue.id, nextStatus);
      setIssue(updated);
      setActivityRefreshKey((k) => k + 1);
      showToast({
        variant: 'success',
        message: `Status moved to ${ISSUE_STATUS_META[updated.status]?.label ?? updated.status}.`,
      });
    } catch (err) {
      const apiErr = extractApiError(err, 'Unable to update issue status');
      showToast({ variant: 'error', message: apiErr.message });
      if (apiErr.status === 409) {
        loadIssue();
      }
    } finally {
      setTransitioningStatus('');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!issue || deleting) return;
    setDeleting(true);
    try {
      await deleteIssueApi(issue.id);
      showToast({
        variant: 'success',
        title: 'Issue deleted',
        message: `${issue.issueId} and its comments were deleted.`,
      });
      navigate('/issues', { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err, 'Unable to delete issue');
      showToast({ variant: 'error', message: apiErr.message });
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <Skeleton className="h-44 w-full rounded-lg" />
            <Skeleton className="h-60 w-full rounded-lg" />
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-80 w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !issue) {
    return (
      <div className="space-y-4">
        <Link
          to="/issues"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to issues
        </Link>
        <ErrorState
          title="Issue unavailable"
          message={loadError || 'This issue does not exist or may have been deleted.'}
          onRetry={isValidId ? () => loadIssue() : undefined}
        />
      </div>
    );
  }

  const editable = canEditIssue(issue, user);
  const assignable = canAssignIssue(issue, user);
  const unassignable = canUnassignIssue(issue, user);
  const deletable = canDeleteIssue(issue, user);
  const { options: allowedTransitions, blockedReason } = getStatusTransitionOptions(issue, user);
  const currentAssigneeId = extractEntityId(issue.assignee) ?? '';

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header */}
      <div className="space-y-3 pb-4 border-b border-[var(--ff-border)]">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--ff-text-muted)]">
          <Link to="/issues" className="hover:text-[var(--ff-text)]">
            Issues
          </Link>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="font-mono text-[var(--ff-text-secondary)]">{issue.issueId}</span>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-[var(--ff-elevated)] border border-[var(--ff-border)] text-[var(--ff-text-secondary)]">
                {issue.issueId}
              </span>
              <StatusBadge status={issue.status} />
              <PriorityBadge priority={issue.priority} />
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ff-text)] break-words">
              {issue.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {editable && (
              <Link to={`/issues/${issue.id}/edit`}>
                <Button variant="secondary" size="sm">
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  Edit
                </Button>
              </Link>
            )}
            {deletable && (
              <Button variant="dangerOutline" size="sm" onClick={() => setDeleteModalOpen(true)}>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Delete
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content + Right Properties Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-8 min-w-0">
          <section
            aria-labelledby="description-heading"
            className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-5 space-y-2.5"
          >
            <h3 id="description-heading" className="text-xs font-semibold uppercase tracking-wider text-[var(--ff-text-muted)]">
              Description
            </h3>
            <p className="text-sm text-[var(--ff-text)] leading-relaxed whitespace-pre-wrap break-words">
              {issue.description}
            </p>
          </section>

          <CommentsSection
            issueId={issue.id}
            onCommentAdded={() => setActivityRefreshKey((k) => k + 1)}
          />

          <ActivityTimeline issueId={issue.id} refreshKey={activityRefreshKey} />
        </div>

        {/* Right Sidebar / Mobile Stacked Properties */}
        <aside aria-label="Issue properties" className="lg:col-span-4 space-y-4">
          {/* Status Workflow Control */}
          <div className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ff-text-muted)]">
              Status Workflow
            </h3>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--ff-text-secondary)]">Current</span>
              <StatusBadge status={issue.status} />
            </div>

            {allowedTransitions.length > 0 && (
              <div className="space-y-2 pt-1">
                {allowedTransitions.map((nextStatus) => (
                  <Button
                    key={nextStatus}
                    variant={nextStatus === 'resolved' ? 'primary' : 'secondary'}
                    size="sm"
                    className="w-full"
                    loading={transitioningStatus === nextStatus}
                    disabled={Boolean(transitioningStatus)}
                    onClick={() => handleStatusTransition(nextStatus)}
                  >
                    {STATUS_ACTION_LABELS[nextStatus] ?? nextStatus}
                  </Button>
                ))}
              </div>
            )}

            {blockedReason && (
              <p className="text-xs text-[var(--ff-text-muted)] bg-[var(--ff-elevated)] p-2.5 rounded border border-[var(--ff-border)]">
                {blockedReason}
              </p>
            )}
          </div>

          {/* Assignment Panel */}
          <div className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ff-text-muted)]">
              Assignee
            </h3>

            <div className="flex items-center gap-2.5">
              {issue.assignee ? (
                <>
                  <Avatar name={issue.assignee.name} role={issue.assignee.role} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--ff-text)] truncate">
                      {issue.assignee.name}
                    </p>
                    <p className="text-[11px] text-[var(--ff-text-muted)] capitalize">
                      {issue.assignee.role}
                    </p>
                  </div>
                </>
              ) : (
                <span className="text-xs text-[var(--ff-text-muted)]">Unassigned</span>
              )}
            </div>

            {assignable && (
              <form onSubmit={handleAssignSubmit} className="space-y-2.5 pt-2 border-t border-[var(--ff-border)]">
                {devsLoaded && developers.length === 0 ? (
                  <p className="text-xs text-[var(--ff-text-muted)]">
                    No developer accounts available for assignment.
                  </p>
                ) : (
                  <>
                    <label
                      htmlFor="assignee-select"
                      className="block text-xs text-[var(--ff-text-secondary)]"
                    >
                      Assign developer
                    </label>
                    <select
                      id="assignee-select"
                      value={selectedAssigneeId}
                      onChange={(e) => setSelectedAssigneeId(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] border border-[var(--ff-border)] cursor-pointer"
                    >
                      <option value="" disabled={!unassignable}>
                        {unassignable ? 'Unassigned (clear)' : 'Unassign disabled while In Progress'}
                      </option>
                      {developers.map((dev) => (
                        <option key={dev.id} value={dev.id}>
                          {dev.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="submit"
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      loading={assigning}
                      disabled={selectedAssigneeId === currentAssigneeId || (selectedAssigneeId === '' && !unassignable)}
                    >
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Save assignment
                    </Button>
                  </>
                )}
              </form>
            )}
          </div>

          {/* Metadata Card */}
          <div className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-4 space-y-3 text-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ff-text-muted)]">
              Details
            </h3>
            <dl className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--ff-text-muted)]">Priority</dt>
                <dd>
                  <PriorityBadge priority={issue.priority} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--ff-text-muted)]">Reporter</dt>
                <dd className="text-[var(--ff-text)] font-medium truncate">
                  {issue.reporter?.name || 'Unknown'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--ff-text-muted)]">Created</dt>
                <dd className="text-[var(--ff-text-secondary)]">{formatDateTime(issue.createdAt)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--ff-text-muted)]">Updated</dt>
                <dd className="text-[var(--ff-text-secondary)]">{formatDateTime(issue.updatedAt)}</dd>
              </div>
              {issue.resolvedAt && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--ff-text-muted)]">Resolved</dt>
                  <dd className="text-emerald-400">{formatDateTime(issue.resolvedAt)}</dd>
                </div>
              )}
            </dl>
          </div>
        </aside>
      </div>

      {/* Permanent Deletion Confirmation Dialog */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        closeDisabled={deleting}
        title={`Delete ${issue.issueId}?`}
        description="This action permanently deletes the issue and all associated comments. Minimal audit history (an issue_deleted record) is retained per FixFlow policy."
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeleteModalOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDeleteConfirm}>
              {deleting ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </>
        }
      />
    </div>
  );
}
