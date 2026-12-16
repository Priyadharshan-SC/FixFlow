import { ApiError } from '../utils/ApiError.js';

export const ISSUE_STATUSES = Object.freeze(['open', 'in_progress', 'resolved']);
export const ISSUE_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'critical']);
export const ISSUE_PRIORITY_RANK = Object.freeze({
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
});
export const ISSUE_SORT_FIELDS = Object.freeze(['createdAt', 'updatedAt', 'priority']);
export const SORT_ORDERS = Object.freeze(['asc', 'desc']);

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 100;
export const MAX_OFFSET = 10000;
export const MAX_SEARCH_LENGTH = 100;

export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  open: Object.freeze({
    in_progress: Object.freeze(['admin', 'developer']),
  }),
  in_progress: Object.freeze({
    resolved: Object.freeze(['admin', 'developer']),
  }),
  resolved: Object.freeze({
    open: Object.freeze(['admin']),
  }),
});

/**
 * Validate whether an actor can transition an issue from currentStatus to nextStatus.
 * Returns { noOp: true } when an authorized actor repeats the current status.
 */
export function validateStatusTransition({
  currentStatus,
  nextStatus,
  actorRole,
  actorId,
  assigneeId,
}) {
  if (!ISSUE_STATUSES.includes(nextStatus)) {
    throw new ApiError(400, 'Invalid issue status value');
  }

  const isAdmin = actorRole === 'admin';
  const isAssignedDeveloper =
    actorRole === 'developer' &&
    assigneeId != null &&
    String(assigneeId) === String(actorId);

  if (!isAdmin && !isAssignedDeveloper) {
    throw new ApiError(
      403,
      'Only an administrator or the currently assigned developer can update issue status',
    );
  }

  if (currentStatus === nextStatus) {
    return { noOp: true };
  }

  const allowedActors = ALLOWED_STATUS_TRANSITIONS[currentStatus]?.[nextStatus];
  if (!allowedActors) {
    throw new ApiError(409, `Invalid status transition from ${currentStatus} to ${nextStatus}`);
  }

  if (!allowedActors.includes(actorRole)) {
    throw new ApiError(403, `Role '${actorRole}' is not permitted to transition from ${currentStatus} to ${nextStatus}`);
  }

  if (nextStatus === 'in_progress' && assigneeId == null) {
    throw new ApiError(409, 'An issue must be assigned to a developer before moving to in_progress');
  }

  return { noOp: false };
}

/**
 * Build standardized offset pagination metadata.
 */
export function buildPaginationMeta(page, limit, totalItems) {
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

  return {
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: totalPages > 0 && page < totalPages,
    hasPreviousPage: totalPages > 0 && page > 1,
  };
}
