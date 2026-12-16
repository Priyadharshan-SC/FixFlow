import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDashboardActivityApi } from '../api/dashboard.api.js';
import { ActivityIcon } from '../components/activity/ActivityTimeline.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { DASHBOARD_ACTIVITY_DEFAULT_LIMIT } from '../constants/activity.constants.js';
import { extractApiError, isRequestCanceled } from '../utils/errors.js';
import {
  formatActivityHeadline,
  formatDateTime,
  formatRelativeTime,
} from '../utils/formatters.js';

export function ActivityPage() {
  const [limit, setLimit] = useState(DASHBOARD_ACTIVITY_DEFAULT_LIMIT);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadFeed = useCallback(async (requestedLimit, signal) => {
    setLoading(true);
    setError('');
    try {
      const data = await getDashboardActivityApi({ limit: requestedLimit }, { signal });
      if (signal?.aborted) return;
      setActivities(data.activities ?? []);
    } catch (err) {
      if (isRequestCanceled(err)) return;
      setError(extractApiError(err, 'Unable to load recent activity feed').message);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadFeed(limit, controller.signal);
    return () => controller.abort();
  }, [limit, loadFeed]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--ff-text-secondary)]">
          Latest permitted team events across FixFlow issues.
        </p>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-[var(--ff-text-muted)]">
            <span>Show:</span>
            <select
              aria-label="Activity limit"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="h-8 px-2.5 text-xs rounded-md bg-[var(--ff-surface)] text-[var(--ff-text)] border border-[var(--ff-border)] cursor-pointer"
            >
              <option value={10}>10 events</option>
              <option value={25}>25 events</option>
              <option value={50}>50 events</option>
            </select>
          </label>

          <Button variant="secondary" size="sm" onClick={() => loadFeed(limit)}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadFeed(limit)} />
      ) : activities.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No recent activity"
          description="Issue creations, updates, status transitions, and comments will appear here."
        />
      ) : (
        <div className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] px-5 py-1">
          <ul className="divide-y divide-[var(--ff-border)]">
            {activities.map((act) => (
              <li key={act.id} className="py-3.5 flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-[var(--ff-elevated)] border border-[var(--ff-border)] flex items-center justify-center shrink-0 mt-0.5">
                  <ActivityIcon action={act.action} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-xs sm:text-sm text-[var(--ff-text)] break-words">
                      {formatActivityHeadline(act)}
                    </p>
                    <time
                      dateTime={act.createdAt}
                      title={formatDateTime(act.createdAt)}
                      className="text-[11px] text-[var(--ff-text-muted)] whitespace-nowrap"
                    >
                      {formatRelativeTime(act.createdAt)}
                    </time>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-[var(--ff-text-muted)]">{act.issueId}</span>
                    {!act.issueDeleted && act.issueTitle ? (
                      <Link
                        to={`/issues/${act.issue}`}
                        className="text-[var(--ff-accent)] hover:underline truncate max-w-lg"
                      >
                        {act.issueTitle}
                      </Link>
                    ) : (
                      <span className="text-[var(--ff-text-muted)] italic">
                        {act.issueDeleted ? 'Deleted issue (minimal admin audit record)' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
