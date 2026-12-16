import { Link, useNavigate } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { formatRelativeTime } from '../../utils/formatters.js';
import { canEditIssue } from '../../utils/permissions.js';
import { Avatar } from '../ui/Avatar.jsx';
import { PriorityBadge, StatusBadge } from '../ui/Badge.jsx';

export function IssueTable({ issues = [] }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="border border-[var(--ff-border)] rounded-lg bg-[var(--ff-surface)] overflow-hidden">
      {/* Desktop compact table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--ff-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ff-text-muted)] bg-[var(--ff-elevated)]/50">
              <th className="py-2.5 px-4 w-28">ID</th>
              <th className="py-2.5 px-4">Title</th>
              <th className="py-2.5 px-3 w-32">Status</th>
              <th className="py-2.5 px-3 w-28">Priority</th>
              <th className="py-2.5 px-3 w-36">Assignee</th>
              <th className="py-2.5 px-3 w-36">Reporter</th>
              <th className="py-2.5 px-3 w-28">Updated</th>
              <th className="py-2.5 px-4 w-16 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ff-border)] text-sm">
            {issues.map((issue) => {
              const editable = canEditIssue(issue, user);
              return (
                <tr
                  key={issue.id}
                  onClick={() => navigate(`/issues/${issue.id}`)}
                  className="hover:bg-[var(--ff-elevated)]/60 transition-colors cursor-pointer group"
                >
                  <td className="py-2.5 px-4 font-mono text-xs text-[var(--ff-text-secondary)] whitespace-nowrap">
                    <Link
                      to={`/issues/${issue.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="hover:text-[var(--ff-accent)]"
                    >
                      {issue.issueId}
                    </Link>
                  </td>
                  <td className="py-2.5 px-4 max-w-xs lg:max-w-md">
                    <Link
                      to={`/issues/${issue.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-[var(--ff-text)] group-hover:text-[var(--ff-accent)] truncate block"
                    >
                      {issue.title}
                    </Link>
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusBadge status={issue.status} />
                  </td>
                  <td className="py-2.5 px-3">
                    <PriorityBadge priority={issue.priority} />
                  </td>
                  <td className="py-2.5 px-3">
                    {issue.assignee ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar
                          name={issue.assignee.name}
                          role={issue.assignee.role}
                          size="xs"
                        />
                        <span className="text-xs text-[var(--ff-text-secondary)] truncate">
                          {issue.assignee.name}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--ff-text-muted)]">Unassigned</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    {issue.reporter ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar
                          name={issue.reporter.name}
                          role={issue.reporter.role}
                          size="xs"
                        />
                        <span className="text-xs text-[var(--ff-text-secondary)] truncate">
                          {issue.reporter.name}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--ff-text-muted)]">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-[var(--ff-text-muted)] whitespace-nowrap">
                    {formatRelativeTime(issue.updatedAt)}
                  </td>
                  <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                    {editable ? (
                      <Link
                        to={`/issues/${issue.id}/edit`}
                        aria-label={`Edit ${issue.issueId}`}
                        title={`Edit ${issue.issueId}`}
                        className="inline-flex p-1.5 rounded text-[var(--ff-text-muted)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)]"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    ) : (
                      <span className="text-xs text-[var(--ff-text-muted)]">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Responsive mobile card list */}
      <ul className="md:hidden divide-y divide-[var(--ff-border)]">
        {issues.map((issue) => (
          <li key={issue.id}>
            <Link
              to={`/issues/${issue.id}`}
              className="block p-4 hover:bg-[var(--ff-elevated)]/60 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--ff-text-secondary)]">
                  {issue.issueId}
                </span>
                <span className="text-[11px] text-[var(--ff-text-muted)]">
                  {formatRelativeTime(issue.updatedAt)}
                </span>
              </div>
              <p className="text-sm font-medium text-[var(--ff-text)] break-words">
                {issue.title}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={issue.status} />
                <PriorityBadge priority={issue.priority} />
                <span className="text-xs text-[var(--ff-text-muted)] ml-auto">
                  {issue.assignee ? issue.assignee.name : 'Unassigned'}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
