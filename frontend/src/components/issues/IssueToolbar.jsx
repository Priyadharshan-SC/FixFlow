import { RotateCcw, Search } from 'lucide-react';
import {
  ISSUE_PRIORITIES,
  ISSUE_PRIORITY_META,
  ISSUE_SORT_OPTIONS,
  ISSUE_STATUSES,
  ISSUE_STATUS_META,
} from '../../constants/issue.constants.js';
import { Button } from '../ui/Button.jsx';

export function IssueToolbar({
  searchInput,
  onSearchChange,
  status,
  onStatusChange,
  priority,
  onPriorityChange,
  scopeValue,
  onScopeChange,
  sortBy,
  sortOrder,
  onSortChange,
  developers = [],
  showDeveloperScopeOptions = false,
  hideScopeSelect = false,
  onClearFilters,
  hasActiveFilters = false,
}) {
  const currentSortKey = `${sortBy}:${sortOrder}`;

  return (
    <div className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-3 space-y-3">
      <div className="flex flex-col lg:flex-row gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-[var(--ff-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by issue ID (FF-...), title, or description…"
            aria-label="Search issues"
            maxLength={100}
            className="w-full h-9 pl-9 pr-3 text-sm rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] placeholder:text-[var(--ff-text-muted)] border border-[var(--ff-border)] focus:border-[var(--ff-accent)]"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
            className="h-9 px-2.5 text-xs rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] border border-[var(--ff-border)] cursor-pointer"
          >
            <option value="">All statuses</option>
            {ISSUE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ISSUE_STATUS_META[s].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => onPriorityChange(e.target.value)}
            className="h-9 px-2.5 text-xs rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] border border-[var(--ff-border)] cursor-pointer"
          >
            <option value="">All priorities</option>
            {ISSUE_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {ISSUE_PRIORITY_META[p].label}
              </option>
            ))}
          </select>

          {!hideScopeSelect && (
            <select
              aria-label="Filter by assignment or reporter"
              value={scopeValue}
              onChange={(e) => onScopeChange(e.target.value)}
              className="h-9 px-2.5 text-xs rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] border border-[var(--ff-border)] cursor-pointer"
            >
              <option value="">All assignees</option>
              <option value="unassigned">Unassigned only</option>
              <option value="assignedToMe">Assigned to me</option>
              <option value="reportedByMe">Reported by me</option>
              {showDeveloperScopeOptions &&
                developers.map((dev) => (
                  <option key={dev.id} value={`dev:${dev.id}`}>
                    Assignee: {dev.name}
                  </option>
                ))}
            </select>
          )}

          <select
            aria-label="Sort issues"
            value={currentSortKey}
            onChange={(e) => {
              const [nextSortBy, nextSortOrder] = e.target.value.split(':');
              onSortChange(nextSortBy, nextSortOrder);
            }}
            className="h-9 px-2.5 text-xs rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] border border-[var(--ff-border)] cursor-pointer"
          >
            {ISSUE_SORT_OPTIONS.map((opt) => (
              <option key={`${opt.sortBy}:${opt.sortOrder}`} value={`${opt.sortBy}:${opt.sortOrder}`}>
                {opt.label}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={onClearFilters}>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Clear filters
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
