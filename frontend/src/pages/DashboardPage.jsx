import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Circle,
  ListTodo,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDashboardActivityApi, getDashboardStatsApi } from '../api/dashboard.api.js';
import { ActivityIcon } from '../components/activity/ActivityTimeline.jsx';
import { PriorityChart } from '../components/dashboard/PriorityChart.jsx';
import { StatusChart } from '../components/dashboard/StatusChart.jsx';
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

export function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const [statsData, activityData] = await Promise.all([
        getDashboardStatsApi({ signal }),
        getDashboardActivityApi({ limit: DASHBOARD_ACTIVITY_DEFAULT_LIMIT }, { signal }),
      ]);
      if (signal?.aborted) return;
      setStats(statsData);
      setRecentActivity(activityData.activities ?? []);
    } catch (err) {
      if (isRequestCanceled(err)) return;
      setError(extractApiError(err, 'Unable to load dashboard statistics').message);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-72 w-full rounded-lg" />
          <Skeleton className="h-72 w-full rounded-lg" />
        </div>
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Dashboard unavailable" message={error} onRetry={() => loadDashboard()} />;
  }

  const overview = stats?.overview ?? {};
  const personal = stats?.personal ?? {};
  const priorityDistribution = stats?.priorityDistribution ?? {};

  const summaryCards = [
    {
      label: 'Total Issues',
      value: overview.totalIssues ?? 0,
      to: '/issues',
      icon: ListTodo,
      accent: 'text-[var(--ff-accent)]',
    },
    {
      label: 'Open Issues',
      value: overview.openIssues ?? 0,
      to: '/issues?status=open',
      icon: Circle,
      accent: 'text-sky-400',
    },
    {
      label: 'In Progress',
      value: overview.inProgressIssues ?? 0,
      to: '/issues?status=in_progress',
      icon: Clock3,
      accent: 'text-amber-400',
    },
    {
      label: 'Resolved Issues',
      value: overview.resolvedIssues ?? 0,
      to: '/issues?status=resolved',
      icon: CheckCircle2,
      accent: 'text-emerald-400',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-[var(--ff-text-secondary)]">
            Team-wide issue telemetry and your personal engineering workload.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => loadDashboard()}>
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {/* Summary Cards */}
      <section aria-label="Summary issue counts" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] hover:border-[var(--ff-border-strong)] p-4 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--ff-text-secondary)]">
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 ${card.accent}`} aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ff-text)] font-mono">
                {card.value}
              </p>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--ff-text-muted)] group-hover:text-[var(--ff-accent)]">
                View issues <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </section>

      {/* Distribution Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <StatusChart overview={overview} />
        <PriorityChart
          priorityDistribution={priorityDistribution}
          totalIssues={overview.totalIssues ?? 0}
        />
      </div>

      {/* Resolution Rate + Personal Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section
          aria-labelledby="resolution-rate-heading"
          className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-5 flex flex-col justify-between"
        >
          <div>
            <h2 id="resolution-rate-heading" className="text-sm font-semibold text-[var(--ff-text)]">
              Resolution Rate
            </h2>
            <p className="mt-1 text-xs text-[var(--ff-text-muted)]">
              Current percentage of issues resolved across the team backlog.
            </p>
            <p className="mt-4 text-3xl font-semibold font-mono text-[var(--ff-text)]">
              {overview.resolutionRate ?? 0}%
            </p>
            <div
              className="mt-3 h-2 w-full rounded-full bg-[var(--ff-elevated)] overflow-hidden"
              aria-hidden="true"
            >
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, overview.resolutionRate ?? 0))}%` }}
              />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--ff-border)] flex items-center justify-between text-xs">
            <span className="text-[var(--ff-text-secondary)]">Unassigned issues</span>
            <Link
              to="/issues?assignee=unassigned"
              className="font-mono font-semibold text-[var(--ff-accent)] hover:underline"
            >
              {overview.unassignedIssues ?? 0}
            </Link>
          </div>
        </section>

        <section
          aria-labelledby="personal-workload-heading"
          className="lg:col-span-2 rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2
              id="personal-workload-heading"
              className="text-sm font-semibold text-[var(--ff-text)]"
            >
              Personal Workload
            </h2>
            <Link to="/issues/my" className="text-xs text-[var(--ff-accent)] hover:underline">
              Open My Issues
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Reported by me', value: personal.reportedByMe ?? 0 },
              { label: 'Assigned to me', value: personal.assignedToMe ?? 0 },
              { label: 'Active assigned', value: personal.activeAssignedToMe ?? 0 },
              { label: 'Resolved assigned', value: personal.resolvedAssignedToMe ?? 0 },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-md border border-[var(--ff-border)] bg-[var(--ff-bg)] p-3"
              >
                <p className="text-[11px] text-[var(--ff-text-muted)]">{item.label}</p>
                <p className="mt-1.5 text-xl font-semibold font-mono text-[var(--ff-text)]">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Activity */}
      <section
        aria-labelledby="recent-activity-heading"
        className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="recent-activity-heading" className="text-sm font-semibold text-[var(--ff-text)]">
            Recent Activity
          </h2>
          <Link to="/activity" className="text-xs text-[var(--ff-accent)] hover:underline">
            View feed
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No recent activity"
            description="Issue events and team comments will appear here as work progresses."
          />
        ) : (
          <ul className="divide-y divide-[var(--ff-border)]">
            {recentActivity.map((act) => (
              <li key={act.id} className="py-3 flex items-start gap-3">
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
                        className="text-[var(--ff-accent)] hover:underline truncate max-w-md"
                      >
                        {act.issueTitle}
                      </Link>
                    ) : (
                      <span className="text-[var(--ff-text-muted)] italic">
                        {act.issueDeleted ? 'Deleted issue (audit tombstone)' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
