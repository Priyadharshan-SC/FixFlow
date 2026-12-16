import mongoose from 'mongoose';
import { ACTIVITY_ACTION_VALUES } from '../constants/activity.constants.js';
import { ISSUE_ID_REGEX } from '../utils/issueId.js';

const activityChangeSchema = new mongoose.Schema(
  {
    field: {
      type: String,
      required: [true, 'Changed field name is required'],
      enum: ['title', 'description', 'priority', 'status', 'assignee'],
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { _id: false },
);

const activityLogSchema = new mongoose.Schema(
  {
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: [true, 'Issue reference is required'],
      immutable: true,
    },
    issueId: {
      type: String,
      required: [true, 'Human-readable issue ID snapshot is required'],
      immutable: true,
      uppercase: true,
      trim: true,
      match: [ISSUE_ID_REGEX, 'Issue ID snapshot must follow FF-XXXXXXXX format'],
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Actor reference is required'],
      immutable: true,
    },
    action: {
      type: String,
      required: [true, 'Activity action is required'],
      enum: {
        values: ACTIVITY_ACTION_VALUES,
        message: 'Unsupported activity action type',
      },
      immutable: true,
    },
    changes: {
      type: [activityChangeSchema],
      default: [],
      immutable: true,
    },
    comment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Comment',
      default: null,
      immutable: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

activityLogSchema.index({ issue: 1, createdAt: -1, _id: -1 });
activityLogSchema.index({ createdAt: -1, _id: -1 });

function formatActorSummary(actorDoc) {
  if (!actorDoc) {
    return null;
  }

  if (typeof actorDoc === 'object' && ('name' in actorDoc || 'role' in actorDoc)) {
    return {
      id: String(actorDoc._id ?? actorDoc.id),
      name: actorDoc.name,
      role: actorDoc.role,
    };
  }

  return {
    id: String(actorDoc),
  };
}

function formatActivityChanges(changes = [], assigneeSummaries = null) {
  if (!Array.isArray(changes)) {
    return [];
  }

  return changes.map((entry) => {
    const base = {
      field: entry.field,
      previousValue: entry.previousValue ?? null,
      newValue: entry.newValue ?? null,
    };

    if (entry.field === 'assignee' && assigneeSummaries instanceof Map) {
      base.previousUser =
        entry.previousValue != null
          ? (assigneeSummaries.get(String(entry.previousValue)) ?? { id: String(entry.previousValue) })
          : null;
      base.newUser =
        entry.newValue != null
          ? (assigneeSummaries.get(String(entry.newValue)) ?? { id: String(entry.newValue) })
          : null;
    }

    return base;
  });
}

/**
 * Project an ActivityLog record for GET /api/issues/:id/activity.
 */
export function formatPublicActivity(activity, assigneeSummaries = null) {
  if (!activity) {
    return null;
  }

  return {
    id: String(activity._id ?? activity.id),
    issue: String(activity.issue?._id ?? activity.issue),
    issueId: activity.issueId,
    actor: formatActorSummary(activity.actor),
    action: activity.action,
    changes: formatActivityChanges(activity.changes, assigneeSummaries),
    comment: activity.comment ? String(activity.comment?._id ?? activity.comment) : null,
    createdAt: activity.createdAt,
  };
}

/**
 * Project an ActivityLog aggregation entry for GET /api/dashboard/activity.
 */
export function formatDashboardActivity(activity, assigneeSummaries = null) {
  if (!activity) {
    return null;
  }

  const issueDeleted = Boolean(activity.issueDeleted);
  const safeChanges =
    issueDeleted && activity.action === 'issue_deleted'
      ? []
      : formatActivityChanges(activity.changes, assigneeSummaries);

  return {
    id: String(activity._id ?? activity.id),
    issue: String(activity.issue?._id ?? activity.issue),
    issueId: activity.issueId,
    issueTitle: issueDeleted ? null : (activity.issueTitle ?? null),
    issueDeleted,
    actor: formatActorSummary(activity.actor),
    action: activity.action,
    changes: safeChanges,
    createdAt: activity.createdAt,
  };
}

export const ActivityLog =
  mongoose.models.ActivityLog ?? mongoose.model('ActivityLog', activityLogSchema);
