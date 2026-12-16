import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  MessageSquarePlus,
  Pencil,
  PlusCircle,
  RefreshCw,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { listIssueActivityApi } from '../../api/activity.api.js';
import { ACTIVITY_DEFAULT_LIMIT } from '../../constants/activity.constants.js';
import { extractApiError, isRequestCanceled } from '../../utils/errors.js';
import {
  formatActivityHeadline,
  formatDateTime,
  formatFieldValue,
  formatRelativeTime,
} from '../../utils/formatters.js';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { Pagination } from '../ui/Pagination.jsx';
import { Skeleton } from '../ui/Skeleton.jsx';

export function ActivityIcon({ action }) {
  switch (action) {
    case 'issue_created':
      return <PlusCircle className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />;
    case 'issue_updated':
      return <Pencil className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />;
    case 'priority_changed':
      return <AlertTriangle className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />;
    case 'issue_assigned':
    case 'issue_reassigned':
      return <UserPlus className="w-3.5 h-3.5 text-[var(--ff-accent)]" aria-hidden="true" />;
    case 'issue_unassigned':
      return <UserMinus className="w-3.5 h-3.5 text-[var(--ff-text-muted)]" aria-hidden="true" />;
    case 'status_changed':
      return <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />;
    case 'issue_reopened':
      return <RefreshCw className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />;
    case 'comment_added':
      return <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--ff-accent)]" aria-hidden="true" />;
    case 'issue_deleted':
      return <Trash2 className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />;
    default:
      return <History className="w-3.5 h-3.5 text-[var(--ff-text-muted)]" aria-hidden="true" />;
  }
}

export function ActivityItem({ activity }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetailDiff =
    activity.action === 'issue_updated' &&
    Array.isArray(activity.changes) &&
    activity.changes.length > 0;

  return (
    <li className="flex items-start gap-3 py-3">
      <div className="w-7 h-7 rounded-full bg-[var(--ff-elevated)] border border-[var(--ff-border)] flex items-center justify-center shrink-0 mt-0.5">
        <ActivityIcon action={activity.action} />
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs sm:text-sm text-[var(--ff-text)] break-words">
            {formatActivityHeadline(activity)}
          </p>
          <time
            dateTime={activity.createdAt}
            title={formatDateTime(activity.createdAt)}
            className="text-[11px] text-[var(--ff-text-muted)] whitespace-nowrap"
          >
            {formatRelativeTime(activity.createdAt)}
          </time>
        </div>

        {hasDetailDiff && (
          <div>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ff-accent)] hover:underline cursor-pointer"
            >
              {expanded ? (
                <>
                  Hide change details <ChevronUp className="w-3 h-3" aria-hidden="true" />
                </>
              ) : (
                <>
                  View change details <ChevronDown className="w-3 h-3" aria-hidden="true" />
                </>
              )}
            </button>

            {expanded && (
              <div className="mt-2 space-y-2 rounded-md border border-[var(--ff-border)] bg-[var(--ff-bg)] p-2.5 text-xs">
                {activity.changes.map((chg) => (
                  <div key={chg.field} className="space-y-1">
                    <span className="font-semibold capitalize text-[var(--ff-text-secondary)]">
                      {chg.field}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="p-2 rounded bg-red-500/5 border border-red-500/20 text-[var(--ff-text-secondary)] whitespace-pre-wrap break-words">
                        <span className="block text-[10px] uppercase text-red-400 mb-0.5">
                          Previous
                        </span>
                        {formatFieldValue(chg.field, chg.previousValue)}
                      </div>
                      <div className="p-2 rounded bg-emerald-500/5 border border-emerald-500/20 text-[var(--ff-text)] whitespace-pre-wrap break-words">
                        <span className="block text-[10px] uppercase text-emerald-400 mb-0.5">
                          Updated
                        </span>
                        {formatFieldValue(chg.field, chg.newValue)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function ActivityTimeline({ issueId, refreshKey = 0 }) {
  const [activities, setActivities] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchActivity = useCallback(
    async (targetPage, signal) => {
      setLoading(true);
      setError('');
      try {
        const data = await listIssueActivityApi(
          issueId,
          { page: targetPage, limit: ACTIVITY_DEFAULT_LIMIT },
          { signal },
        );
        if (signal?.aborted) return;
        setActivities(data.activities ?? []);
        setPagination(data.pagination ?? null);
      } catch (err) {
        if (isRequestCanceled(err)) return;
        setError(extractApiError(err, 'Unable to load activity history').message);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [issueId],
  );

  useEffect(() => {
    setPage(1);
  }, [refreshKey]);

  useEffect(() => {
    const controller = new AbortController();
    fetchActivity(page, controller.signal);
    return () => controller.abort();
  }, [fetchActivity, page, refreshKey]);

  return (
    <section aria-labelledby="activity-heading" className="space-y-3">
      <h2 id="activity-heading" className="text-sm font-semibold text-[var(--ff-text)]">
        Activity Timeline{pagination ? ` (${pagination.totalItems})` : ''}
      </h2>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchActivity(page)} />
      ) : activities.length === 0 ? (
        <EmptyState
          icon={History}
          title="No activity recorded yet"
          description="Activity tracking applies from Phase 5 onward and records future changes to this issue."
        />
      ) : (
        <div className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] px-4 py-1">
          <ul className="divide-y divide-[var(--ff-border)]">
            {activities.map((activity) => (
              <ActivityItem key={activity.id} activity={activity} />
            ))}
          </ul>
          <div className="py-2">
            <Pagination
              pagination={pagination}
              itemLabel="events"
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          </div>
        </div>
      )}
    </section>
  );
}
