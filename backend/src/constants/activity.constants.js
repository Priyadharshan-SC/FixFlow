export const ACTIVITY_ACTIONS = Object.freeze({
  ISSUE_CREATED: 'issue_created',
  ISSUE_UPDATED: 'issue_updated',
  PRIORITY_CHANGED: 'priority_changed',
  ISSUE_ASSIGNED: 'issue_assigned',
  ISSUE_REASSIGNED: 'issue_reassigned',
  ISSUE_UNASSIGNED: 'issue_unassigned',
  STATUS_CHANGED: 'status_changed',
  ISSUE_REOPENED: 'issue_reopened',
  COMMENT_ADDED: 'comment_added',
  ISSUE_DELETED: 'issue_deleted',
});

export const ACTIVITY_ACTION_VALUES = Object.freeze(Object.values(ACTIVITY_ACTIONS));

export const ACTIVITY_CHANGE_FIELDS = Object.freeze({
  title: 'string',
  description: 'string',
  priority: 'priority',
  status: 'status',
  assignee: 'assignee',
});

export const COMMENT_MAX_LENGTH = 2000;
export const COMMENT_DEFAULT_PAGE = 1;
export const COMMENT_DEFAULT_LIMIT = 20;
export const COMMENT_MAX_LIMIT = 100;

export const ACTIVITY_DEFAULT_PAGE = 1;
export const ACTIVITY_DEFAULT_LIMIT = 20;
export const ACTIVITY_MAX_LIMIT = 100;

export const DASHBOARD_ACTIVITY_DEFAULT_LIMIT = 10;
export const DASHBOARD_ACTIVITY_MAX_LIMIT = 50;
