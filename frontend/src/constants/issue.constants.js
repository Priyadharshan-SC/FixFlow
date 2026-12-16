export const ISSUE_STATUSES = Object.freeze(['open', 'in_progress', 'resolved']);

export const ISSUE_STATUS_META = Object.freeze({
  open: Object.freeze({
    value: 'open',
    label: 'Open',
    badgeClass: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
    dotClass: 'text-sky-400',
    chartColor: '#38BDF8',
  }),
  in_progress: Object.freeze({
    value: 'in_progress',
    label: 'In Progress',
    badgeClass: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    dotClass: 'text-amber-400',
    chartColor: '#EAB308',
  }),
  resolved: Object.freeze({
    value: 'resolved',
    label: 'Resolved',
    badgeClass: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    dotClass: 'text-emerald-400',
    chartColor: '#22C55E',
  }),
});

export const ISSUE_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'critical']);

export const ISSUE_PRIORITY_META = Object.freeze({
  low: Object.freeze({
    value: 'low',
    label: 'Low',
    badgeClass: 'bg-zinc-500/12 text-zinc-400 border-zinc-500/25',
    chartColor: '#71717A',
  }),
  medium: Object.freeze({
    value: 'medium',
    label: 'Medium',
    badgeClass: 'bg-yellow-500/12 text-yellow-400 border-yellow-500/25',
    chartColor: '#EAB308',
  }),
  high: Object.freeze({
    value: 'high',
    label: 'High',
    badgeClass: 'bg-orange-500/12 text-orange-400 border-orange-500/25',
    chartColor: '#F97316',
  }),
  critical: Object.freeze({
    value: 'critical',
    label: 'Critical',
    badgeClass: 'bg-red-500/12 text-red-400 border-red-500/25',
    chartColor: '#EF4444',
  }),
});

export const ISSUE_SORT_OPTIONS = Object.freeze([
  { label: 'Recently created', sortBy: 'createdAt', sortOrder: 'desc' },
  { label: 'Oldest created', sortBy: 'createdAt', sortOrder: 'asc' },
  { label: 'Recently updated', sortBy: 'updatedAt', sortOrder: 'desc' },
  { label: 'Priority (High → Low)', sortBy: 'priority', sortOrder: 'desc' },
  { label: 'Priority (Low → High)', sortBy: 'priority', sortOrder: 'asc' },
]);

export const ISSUE_LIMITS = Object.freeze({
  TITLE_MIN: 5,
  TITLE_MAX: 150,
  DESCRIPTION_MIN: 10,
  DESCRIPTION_MAX: 5000,
  DEFAULT_PAGE_SIZE: 10,
  MAX_PAGE_SIZE: 100,
});
