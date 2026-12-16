import { extractEntityId } from './formatters.js';

/**
 * UI permission matrix mirroring FixFlow backend rules.
 * Note: UI checks improve usability only — backend enforcement remains authoritative.
 */
export function isAdmin(user) {
  return user?.role === 'admin';
}

export function isIssueReporter(issue, user) {
  const reporterId = extractEntityId(issue?.reporter);
  const userId = extractEntityId(user);
  return Boolean(reporterId && userId && String(reporterId) === String(userId));
}

export function isIssueAssignee(issue, user) {
  const assigneeId = extractEntityId(issue?.assignee);
  const userId = extractEntityId(user);
  return Boolean(assigneeId && userId && String(assigneeId) === String(userId));
}

export function canEditIssue(issue, user) {
  if (!issue || !user) return false;
  if (isAdmin(user)) return true;
  return user.role === 'developer' && isIssueReporter(issue, user) && issue.status === 'open';
}

export function canEditIssuePriority(issue, user) {
  return Boolean(issue && user && isAdmin(user));
}

export function canAssignIssue(issue, user) {
  return Boolean(issue && user && isAdmin(user) && issue.status !== 'resolved');
}

export function canUnassignIssue(issue, user) {
  return Boolean(issue && user && isAdmin(user) && issue.status === 'open');
}

export function canDeleteIssue(issue, user) {
  return Boolean(issue && user && isAdmin(user));
}

export function canListDevelopers(user) {
  return isAdmin(user);
}

/**
 * Return allowed next statuses and explanatory hint when blocked by workflow preconditions.
 */
export function getStatusTransitionOptions(issue, user) {
  if (!issue || !user) {
    return { options: [], blockedReason: null };
  }

  const admin = isAdmin(user);
  const assignedDev = user.role === 'developer' && isIssueAssignee(issue, user);
  const hasAssignee = Boolean(extractEntityId(issue.assignee));

  if (!admin && !assignedDev) {
    return { options: [], blockedReason: null };
  }

  if (issue.status === 'open') {
    if (!hasAssignee) {
      return {
        options: [],
        blockedReason: 'Assign a developer before moving this issue to In Progress.',
      };
    }
    return { options: ['in_progress'], blockedReason: null };
  }

  if (issue.status === 'in_progress') {
    return { options: ['resolved'], blockedReason: null };
  }

  if (issue.status === 'resolved') {
    if (admin) {
      return { options: ['open'], blockedReason: null };
    }
    return {
      options: [],
      blockedReason: 'Only an administrator can reopen a resolved issue.',
    };
  }

  return { options: [], blockedReason: null };
}
