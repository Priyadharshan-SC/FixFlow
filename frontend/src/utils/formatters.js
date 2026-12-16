import { ISSUE_PRIORITIES, ISSUE_PRIORITY_META, ISSUE_STATUS_META } from '../constants/issue.constants.js';
import { ACTIVITY_ACTION_LABELS } from '../constants/activity.constants.js';

export function getStatusMeta(status) {
  return (
    ISSUE_STATUS_META[status] ?? {
      value: status ?? 'unknown',
      label: status ?? 'Unknown',
      badgeClass: 'bg-zinc-500/12 text-zinc-400 border-zinc-500/25',
      dotClass: 'text-zinc-400',
      chartColor: '#71717A',
    }
  );
}

export function getPriorityMeta(priority) {
  return (
    ISSUE_PRIORITY_META[priority] ?? {
      value: priority ?? 'unknown',
      label: priority ?? 'Unknown',
      badgeClass: 'bg-zinc-500/12 text-zinc-400 border-zinc-500/25',
      chartColor: '#71717A',
    }
  );
}

export function getInitials(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return '?';
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatDateTime(isoValue) {
  if (!isoValue) {
    return '—';
  }
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(isoValue) {
  if (!isoValue) {
    return '—';
  }
  const date = new Date(isoValue);
  const diffMs = date.getTime() - Date.now();
  if (Number.isNaN(diffMs)) {
    return '—';
  }
  const absSec = Math.round(Math.abs(diffMs) / 1000);
  if (absSec < 45) return 'just now';
  const absMin = Math.round(absSec / 60);
  if (absMin < 60) return `${absMin}m ago`;
  const absHr = Math.round(absMin / 60);
  if (absHr < 24) return `${absHr}h ago`;
  const absDay = Math.round(absHr / 24);
  if (absDay < 30) return `${absDay}d ago`;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatFieldValue(field, value, resolvedUser) {
  if (field === 'status') {
    return getStatusMeta(value).label;
  }
  if (field === 'priority') {
    return ISSUE_PRIORITIES.includes(value) ? getPriorityMeta(value).label : String(value ?? 'None');
  }
  if (field === 'assignee') {
    if (value == null) return 'Unassigned';
    if (resolvedUser?.name) return resolvedUser.name;
    return `Developer (${String(value).slice(-6)})`;
  }
  if (value == null || value === '') {
    return 'None';
  }
  return String(value);
}

export function formatActivityHeadline(activity) {
  const actorName = activity?.actor?.name || 'System / Removed User';
  const action = activity?.action;
  const changes = Array.isArray(activity?.changes) ? activity.changes : [];

  if (action === 'issue_created') {
    const priorityChange = changes.find((c) => c.field === 'priority');
    return priorityChange
      ? `${actorName} created this issue with ${getPriorityMeta(priorityChange.newValue).label} priority`
      : `${actorName} created this issue`;
  }

  if (action === 'priority_changed' && changes[0]) {
    return `${actorName} changed priority from ${getPriorityMeta(changes[0].previousValue).label} to ${getPriorityMeta(changes[0].newValue).label}`;
  }

  if ((action === 'status_changed' || action === 'issue_reopened') && changes[0]) {
    const verb = action === 'issue_reopened' ? 'reopened this issue' : 'changed status';
    return `${actorName} ${verb} from ${getStatusMeta(changes[0].previousValue).label} to ${getStatusMeta(changes[0].newValue).label}`;
  }

  if (action === 'issue_assigned' && changes[0]) {
    const targetName = formatFieldValue('assignee', changes[0].newValue, changes[0].newUser);
    return `${actorName} assigned the issue to ${targetName}`;
  }

  if (action === 'issue_reassigned' && changes[0]) {
    const prevName = formatFieldValue('assignee', changes[0].previousValue, changes[0].previousUser);
    const nextName = formatFieldValue('assignee', changes[0].newValue, changes[0].newUser);
    return `${actorName} reassigned the issue from ${prevName} to ${nextName}`;
  }

  if (action === 'issue_unassigned' && changes[0]) {
    const prevName = formatFieldValue('assignee', changes[0].previousValue, changes[0].previousUser);
    return `${actorName} unassigned ${prevName}`;
  }

  if (action === 'issue_updated') {
    const fields = changes.map((c) => c.field).filter(Boolean);
    return fields.length > 0
      ? `${actorName} updated ${fields.join(' and ')}`
      : `${actorName} updated issue details`;
  }

  if (action === 'comment_added') {
    return `${actorName} added a comment`;
  }

  if (action === 'issue_deleted') {
    return `${actorName} permanently deleted ${activity?.issueId || 'this issue'}`;
  }

  return `${actorName} ${ACTIVITY_ACTION_LABELS[action] ?? `recorded event (${action || 'unknown'})`}`;
}

export function extractEntityId(entity) {
  if (!entity) return null;
  if (typeof entity === 'object') {
    return entity.id ?? entity._id ?? null;
  }
  return String(entity);
}
