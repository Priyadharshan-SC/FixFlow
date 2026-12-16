import mongoose from 'mongoose';
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
} from '../constants/issue.constants.js';
import { ISSUE_ID_REGEX } from '../utils/issueId.js';

const issueSchema = new mongoose.Schema(
  {
    issueId: {
      type: String,
      required: [true, 'Issue ID is required'],
      unique: true,
      immutable: true,
      uppercase: true,
      trim: true,
      match: [ISSUE_ID_REGEX, 'Issue ID must follow FF-XXXXXXXX format'],
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [5, 'Title must be between 5 and 150 characters'],
      maxlength: [150, 'Title must be between 5 and 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be between 10 and 5000 characters'],
      maxlength: [5000, 'Description must be between 10 and 5000 characters'],
    },
    status: {
      type: String,
      enum: {
        values: ISSUE_STATUSES,
        message: 'Status must be open, in_progress, or resolved',
      },
      default: 'open',
    },
    priority: {
      type: String,
      enum: {
        values: ISSUE_PRIORITIES,
        message: 'Priority must be low, medium, high, or critical',
      },
      default: 'medium',
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter is required'],
      immutable: true,
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    // Internal optimistic/write-lock counter used to serialize comments against deletion
    commentRevision: {
      type: Number,
      default: 0,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        delete ret.commentRevision;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        delete ret.commentRevision;
        return ret;
      },
    },
  },
);

// Query-driven compound and sort indexes (issueId unique index is declared on the field above)
issueSchema.index({ status: 1, createdAt: -1 });
issueSchema.index({ priority: 1, createdAt: -1 });
issueSchema.index({ assignee: 1, status: 1 });
issueSchema.index({ reporter: 1, createdAt: -1 });
issueSchema.index({ createdAt: -1 });

function formatIssueUserSummary(userDoc) {
  if (!userDoc) {
    return null;
  }

  if (typeof userDoc === 'object' && ('name' in userDoc || 'role' in userDoc)) {
    return {
      id: String(userDoc._id ?? userDoc.id),
      name: userDoc.name,
      role: userDoc.role,
    };
  }

  return {
    id: String(userDoc),
  };
}

/**
 * Project an Issue document or aggregation record into a sanitized public API object.
 */
export function formatPublicIssue(issue) {
  if (!issue) {
    return null;
  }

  return {
    id: String(issue._id ?? issue.id),
    issueId: issue.issueId,
    title: issue.title,
    description: issue.description,
    priority: issue.priority,
    status: issue.status,
    reporter: formatIssueUserSummary(issue.reporter),
    assignee: formatIssueUserSummary(issue.assignee),
    resolvedAt: issue.resolvedAt ?? null,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt,
  };
}

export const Issue = mongoose.models.Issue ?? mongoose.model('Issue', issueSchema);
