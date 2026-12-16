import mongoose from 'mongoose';
import {
  ACTIVITY_ACTION_VALUES,
  ACTIVITY_ACTIONS,
} from '../constants/activity.constants.js';
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  buildPaginationMeta,
} from '../constants/issue.constants.js';
import { ActivityLog, formatPublicActivity } from '../models/ActivityLog.js';
import { Issue } from '../models/Issue.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { bindSession, toObjectIdIfValid } from '../utils/transaction.js';

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;

function assertNonEmptyString(value, fieldLabel) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ApiError(500, `Invalid activity metadata for ${fieldLabel}`);
  }
  return value.trim();
}

function validateChangesForAction(action, changes = [], comment = null) {
  if (!Array.isArray(changes)) {
    throw new ApiError(500, 'Activity changes must be an array');
  }

  switch (action) {
    case ACTIVITY_ACTIONS.ISSUE_CREATED: {
      if (comment != null || changes.length === 0) {
        throw new ApiError(500, 'issue_created requires initial metadata changes and no comment reference');
      }
      return changes.map((entry) => {
        if (entry?.field === 'status') {
          if (entry.previousValue !== null || !ISSUE_STATUSES.includes(entry.newValue)) {
            throw new ApiError(500, 'Invalid status metadata on issue_created');
          }
          return { field: 'status', previousValue: null, newValue: entry.newValue };
        }
        if (entry?.field === 'priority') {
          if (entry.previousValue !== null || !ISSUE_PRIORITIES.includes(entry.newValue)) {
            throw new ApiError(500, 'Invalid priority metadata on issue_created');
          }
          return { field: 'priority', previousValue: null, newValue: entry.newValue };
        }
        throw new ApiError(500, 'Unexpected field in issue_created metadata');
      });
    }

    case ACTIVITY_ACTIONS.ISSUE_UPDATED: {
      if (comment != null || changes.length === 0 || changes.length > 2) {
        throw new ApiError(500, 'issue_updated requires 1 or 2 field changes and no comment reference');
      }
      return changes.map((entry) => {
        if (entry?.field !== 'title' && entry?.field !== 'description') {
          throw new ApiError(500, 'issue_updated only allows title or description changes');
        }
        return {
          field: entry.field,
          previousValue: assertNonEmptyString(entry.previousValue, `${entry.field}.previousValue`),
          newValue: assertNonEmptyString(entry.newValue, `${entry.field}.newValue`),
        };
      });
    }

    case ACTIVITY_ACTIONS.PRIORITY_CHANGED: {
      if (comment != null || changes.length !== 1) {
        throw new ApiError(500, 'priority_changed requires exactly one priority change');
      }
      const [entry] = changes;
      if (
        entry?.field !== 'priority' ||
        !ISSUE_PRIORITIES.includes(entry.previousValue) ||
        !ISSUE_PRIORITIES.includes(entry.newValue) ||
        entry.previousValue === entry.newValue
      ) {
        throw new ApiError(500, 'Invalid priority_changed metadata');
      }
      return [{ field: 'priority', previousValue: entry.previousValue, newValue: entry.newValue }];
    }

    case ACTIVITY_ACTIONS.ISSUE_ASSIGNED: {
      if (comment != null || changes.length !== 1) {
        throw new ApiError(500, 'issue_assigned requires exactly one assignee change');
      }
      const [entry] = changes;
      if (entry?.field !== 'assignee' || entry.previousValue !== null) {
        throw new ApiError(500, 'Invalid issue_assigned metadata');
      }
      return [
        {
          field: 'assignee',
          previousValue: null,
          newValue: assertNonEmptyString(String(entry.newValue ?? ''), 'assignee.newValue'),
        },
      ];
    }

    case ACTIVITY_ACTIONS.ISSUE_REASSIGNED: {
      if (comment != null || changes.length !== 1) {
        throw new ApiError(500, 'issue_reassigned requires exactly one assignee change');
      }
      const [entry] = changes;
      const prev = assertNonEmptyString(
        entry?.previousValue == null ? '' : String(entry.previousValue),
        'assignee.previousValue',
      );
      const next = assertNonEmptyString(
        entry?.newValue == null ? '' : String(entry.newValue),
        'assignee.newValue',
      );
      if (entry?.field !== 'assignee' || prev === next) {
        throw new ApiError(500, 'Invalid issue_reassigned metadata');
      }
      return [{ field: 'assignee', previousValue: prev, newValue: next }];
    }

    case ACTIVITY_ACTIONS.ISSUE_UNASSIGNED: {
      if (comment != null || changes.length !== 1) {
        throw new ApiError(500, 'issue_unassigned requires exactly one assignee change');
      }
      const [entry] = changes;
      const prev = assertNonEmptyString(
        entry?.previousValue == null ? '' : String(entry.previousValue),
        'assignee.previousValue',
      );
      if (entry?.field !== 'assignee' || entry.newValue !== null) {
        throw new ApiError(500, 'Invalid issue_unassigned metadata');
      }
      return [{ field: 'assignee', previousValue: prev, newValue: null }];
    }

    case ACTIVITY_ACTIONS.STATUS_CHANGED:
    case ACTIVITY_ACTIONS.ISSUE_REOPENED: {
      if (comment != null || changes.length !== 1) {
        throw new ApiError(500, `${action} requires exactly one status change`);
      }
      const [entry] = changes;
      if (
        entry?.field !== 'status' ||
        !ISSUE_STATUSES.includes(entry.previousValue) ||
        !ISSUE_STATUSES.includes(entry.newValue) ||
        entry.previousValue === entry.newValue
      ) {
        throw new ApiError(500, `Invalid ${action} metadata`);
      }
      return [{ field: 'status', previousValue: entry.previousValue, newValue: entry.newValue }];
    }

    case ACTIVITY_ACTIONS.COMMENT_ADDED: {
      if (!comment || changes.length !== 0) {
        throw new ApiError(500, 'comment_added requires a comment reference and no field changes');
      }
      return [];
    }

    case ACTIVITY_ACTIONS.ISSUE_DELETED: {
      if (comment != null || changes.length !== 0) {
        throw new ApiError(500, 'issue_deleted must contain only minimal metadata without comment or field changes');
      }
      return [];
    }

    default:
      throw new ApiError(500, 'Unsupported activity action type');
  }
}

/**
 * Resolve assignee ObjectIds embedded in activity change arrays in a single batched query.
 */
export async function resolveAssigneeSummaries(UserModel, activities = []) {
  const uniqueIds = new Set();

  for (const act of activities) {
    if (!Array.isArray(act?.changes)) {
      continue;
    }
    for (const change of act.changes) {
      if (change?.field !== 'assignee') {
        continue;
      }
      if (change.previousValue && OBJECT_ID_HEX_REGEX.test(String(change.previousValue))) {
        uniqueIds.add(String(change.previousValue));
      }
      if (change.newValue && OBJECT_ID_HEX_REGEX.test(String(change.newValue))) {
        uniqueIds.add(String(change.newValue));
      }
    }
  }

  const summaries = new Map();
  if (uniqueIds.size === 0 || !UserModel || typeof UserModel.find !== 'function') {
    return summaries;
  }

  const idList = Array.from(uniqueIds).map(toObjectIdIfValid);
  const users = await UserModel.find({ _id: { $in: idList } }).select('name role');
  for (const user of users ?? []) {
    const id = String(user._id ?? user.id);
    summaries.set(id, {
      id,
      name: user.name,
      role: user.role,
    });
  }

  return summaries;
}

/**
 * Create the centralized activity logging and retrieval service.
 */
export function createActivityService({
  ActivityLogModel = ActivityLog,
  IssueModel = Issue,
  UserModel = User,
  beforeRecordActivityFn,
} = {}) {
  async function recordActivity({
    issue,
    issueId,
    actor,
    action,
    changes = [],
    comment = null,
    session,
  }) {
    if (!ACTIVITY_ACTION_VALUES.includes(action)) {
      throw new ApiError(500, 'Unsupported activity action type');
    }
    if (!issue || !issueId || !actor) {
      throw new ApiError(500, 'Activity event requires issue, issueId, and actor');
    }

    const validatedChanges = validateChangesForAction(action, changes, comment);

    if (typeof beforeRecordActivityFn === 'function') {
      await beforeRecordActivityFn({
        issue,
        issueId,
        actor,
        action,
        changes: validatedChanges,
        comment,
        session,
      });
    }

    const docPayload = {
      issue: toObjectIdIfValid(issue),
      issueId: String(issueId).trim().toUpperCase(),
      actor: toObjectIdIfValid(actor),
      action,
      changes: validatedChanges,
      comment: comment ? toObjectIdIfValid(comment) : null,
    };

    const createResult = session
      ? await ActivityLogModel.create([docPayload], { session })
      : await ActivityLogModel.create([docPayload]);

    return Array.isArray(createResult) ? createResult[0] : createResult;
  }

  async function getIssueActivity({ id, query }) {
    const existingIssue = await bindSession(IssueModel.findById(id).select('_id'), null);
    if (!existingIssue) {
      throw new ApiError(404, 'Issue not found');
    }

    const { page, limit } = query;
    const skip = (page - 1) * limit;
    const filter = { issue: toObjectIdIfValid(id) };

    const [activities, totalItems] = await Promise.all([
      ActivityLogModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .populate('actor', 'name role'),
      ActivityLogModel.countDocuments(filter),
    ]);

    const assigneeSummaries = await resolveAssigneeSummaries(UserModel, activities);

    return {
      activities: activities.map((entry) => formatPublicActivity(entry, assigneeSummaries)),
      pagination: buildPaginationMeta(page, limit, totalItems),
    };
  }

  return {
    recordActivity,
    getIssueActivity,
  };
}
