import { useCallback, useEffect, useState } from 'react';
import { ListTodo, Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { listIssuesApi } from '../../api/issues.api.js';
import { listDevelopersApi } from '../../api/users.api.js';
import { ISSUE_LIMITS } from '../../constants/issue.constants.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { extractApiError, isRequestCanceled } from '../../utils/errors.js';
import { canListDevelopers } from '../../utils/permissions.js';
import { Button } from '../ui/Button.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { Pagination } from '../ui/Pagination.jsx';
import { SkeletonTable } from '../ui/Skeleton.jsx';
import { IssueTable } from './IssueTable.jsx';
import { IssueToolbar } from './IssueToolbar.jsx';

function parsePositiveIntParam(rawValue, fallback) {
  const parsed = Number(rawValue);
  if (Number.isInteger(parsed) && parsed >= 1) {
    return parsed;
  }
  return fallback;
}

function resolveScopeFromParams(searchParams, fixedScope) {
  if (fixedScope) return fixedScope;
  const assignee = searchParams.get('assignee');
  const assignedToMe = searchParams.get('assignedToMe');
  const reportedByMe = searchParams.get('reportedByMe');

  if (assignee === 'unassigned') return 'unassigned';
  if (assignee) return `dev:${assignee}`;
  if (assignedToMe === 'true') return 'assignedToMe';
  if (reportedByMe === 'true') return 'reportedByMe';
  return '';
}

export function IssuesExplorer({
  fixedScope = null,
  emptyTitle = 'No issues found',
  emptyDescription = 'Try clearing your active filters or create a new issue.',
}) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const adminCanListDevelopers = canListDevelopers(user);

  const urlSearch = searchParams.get('search') ?? '';
  const status = searchParams.get('status') ?? '';
  const priority = searchParams.get('priority') ?? '';
  const sortBy = searchParams.get('sortBy') ?? 'createdAt';
  const sortOrder = searchParams.get('sortOrder') ?? 'desc';
  const page = parsePositiveIntParam(searchParams.get('page'), 1);
  const limit = Math.min(
    parsePositiveIntParam(searchParams.get('limit'), ISSUE_LIMITS.DEFAULT_PAGE_SIZE),
    ISSUE_LIMITS.MAX_PAGE_SIZE,
  );
  const scopeValue = resolveScopeFromParams(searchParams, fixedScope);

  // Preserve explicit false boolean query values when present on All Issues URLs
  const rawAssignedToMe = searchParams.get('assignedToMe');
  const rawReportedByMe = searchParams.get('reportedByMe');

  const [searchInput, setSearchInput] = useState(urlSearch);
  const debouncedSearch = useDebounce(searchInput, 300);

  const [issues, setIssues] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [developers, setDevelopers] = useState([]);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const updateQueryParams = useCallback(
    (mutator) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        mutator(next);
        return next;
      });
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (searchInput === debouncedSearch && debouncedSearch.trim() !== urlSearch.trim()) {
      updateQueryParams((next) => {
        if (debouncedSearch.trim()) {
          next.set('search', debouncedSearch.trim());
        } else {
          next.delete('search');
        }
        next.set('page', '1');
      });
    }
  }, [debouncedSearch, searchInput, urlSearch, updateQueryParams]);

  useEffect(() => {
    if (!adminCanListDevelopers || fixedScope) {
      return undefined;
    }
    const controller = new AbortController();
    listDevelopersApi({ page: 1, limit: 100 }, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setDevelopers(res.developers ?? []);
        }
      })
      .catch(() => {
        // Non-critical filter enrichment failure should not block issue table
      });
    return () => controller.abort();
  }, [adminCanListDevelopers, fixedScope]);

  const fetchIssues = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');

      const query = {
        page,
        limit,
        sortBy,
        sortOrder,
      };
      if (urlSearch.trim()) query.search = urlSearch.trim();
      if (status) query.status = status;
      if (priority) query.priority = priority;

      if (scopeValue === 'unassigned') {
        query.assignee = 'unassigned';
      } else if (scopeValue.startsWith('dev:')) {
        query.assignee = scopeValue.slice(4);
      } else if (scopeValue === 'assignedToMe') {
        query.assignedToMe = true;
      } else if (scopeValue === 'reportedByMe') {
        query.reportedByMe = true;
      } else {
        if (rawAssignedToMe === 'false') query.assignedToMe = false;
        if (rawReportedByMe === 'false') query.reportedByMe = false;
      }

      try {
        const data = await listIssuesApi(query, { signal });
        if (signal?.aborted) return;
        setIssues(data.issues ?? []);
        setPagination(data.pagination ?? null);
      } catch (err) {
        if (isRequestCanceled(err)) return;
        setError(extractApiError(err, 'Unable to load issues').message);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [
      limit,
      page,
      priority,
      rawAssignedToMe,
      rawReportedByMe,
      scopeValue,
      sortBy,
      sortOrder,
      status,
      urlSearch,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchIssues(controller.signal);
    return () => controller.abort();
  }, [fetchIssues]);

  // If user deletes last item on page > 1 or lands past totalPages, recover to last valid page
  useEffect(() => {
    if (!loading && pagination && page > 1 && pagination.totalPages > 0 && page > pagination.totalPages) {
      updateQueryParams((next) => {
        next.set('page', String(pagination.totalPages));
      });
    }
  }, [loading, page, pagination, updateQueryParams]);

  const hasActiveFilters = Boolean(
    urlSearch ||
      status ||
      priority ||
      (!fixedScope && scopeValue) ||
      sortBy !== 'createdAt' ||
      sortOrder !== 'desc',
  );

  return (
    <div className="space-y-4">
      <IssueToolbar
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        status={status}
        onStatusChange={(nextStatus) =>
          updateQueryParams((next) => {
            if (nextStatus) next.set('status', nextStatus);
            else next.delete('status');
            next.set('page', '1');
          })
        }
        priority={priority}
        onPriorityChange={(nextPriority) =>
          updateQueryParams((next) => {
            if (nextPriority) next.set('priority', nextPriority);
            else next.delete('priority');
            next.set('page', '1');
          })
        }
        scopeValue={scopeValue}
        hideScopeSelect={Boolean(fixedScope)}
        showDeveloperScopeOptions={adminCanListDevelopers}
        developers={developers}
        onScopeChange={(nextScope) =>
          updateQueryParams((next) => {
            next.delete('assignee');
            next.delete('assignedToMe');
            next.delete('reportedByMe');
            if (nextScope === 'unassigned') next.set('assignee', 'unassigned');
            else if (nextScope === 'assignedToMe') next.set('assignedToMe', 'true');
            else if (nextScope === 'reportedByMe') next.set('reportedByMe', 'true');
            else if (nextScope.startsWith('dev:')) next.set('assignee', nextScope.slice(4));
            next.set('page', '1');
          })
        }
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={(nextSortBy, nextSortOrder) =>
          updateQueryParams((next) => {
            next.set('sortBy', nextSortBy);
            next.set('sortOrder', nextSortOrder);
            next.set('page', '1');
          })
        }
        hasActiveFilters={hasActiveFilters}
        onClearFilters={() => {
          setSearchInput('');
          setSearchParams(new URLSearchParams());
        }}
      />

      {loading ? (
        <SkeletonTable rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchIssues()} />
      ) : issues.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title={emptyTitle}
          description={emptyDescription}
          action={
            hasActiveFilters ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchInput('');
                  setSearchParams(new URLSearchParams());
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Link to="/issues/new">
                <Button size="sm">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Create issue
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <>
          <IssueTable issues={issues} />
          <Pagination
            pagination={pagination}
            itemLabel="issues"
            pageSizeOptions={[10, 20, 50]}
            onPageChange={(nextPage) =>
              updateQueryParams((next) => {
                next.set('page', String(nextPage));
              })
            }
            onLimitChange={(nextLimit) =>
              updateQueryParams((next) => {
                next.set('limit', String(nextLimit));
                next.set('page', '1');
              })
            }
          />
        </>
      )}
    </div>
  );
}
