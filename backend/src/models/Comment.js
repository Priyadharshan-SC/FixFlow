import mongoose from 'mongoose';
import { COMMENT_MAX_LENGTH } from '../constants/activity.constants.js';

const commentSchema = new mongoose.Schema(
  {
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: [true, 'Issue reference is required'],
      immutable: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Author reference is required'],
      immutable: true,
    },
    content: {
      type: String,
      required: [true, 'Comment content is required'],
      trim: true,
      minlength: [1, 'Comment content cannot be empty'],
      maxlength: [COMMENT_MAX_LENGTH, `Comment content must not exceed ${COMMENT_MAX_LENGTH} characters`],
    },
  },
  {
    timestamps: true,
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

commentSchema.index({ issue: 1, createdAt: -1, _id: -1 });

function formatAuthorSummary(authorDoc) {
  if (!authorDoc) {
    return null;
  }

  if (typeof authorDoc === 'object' && ('name' in authorDoc || 'role' in authorDoc)) {
    return {
      id: String(authorDoc._id ?? authorDoc.id),
      name: authorDoc.name,
      role: authorDoc.role,
    };
  }

  return {
    id: String(authorDoc),
  };
}

/**
 * Project a Comment document or plain record into a sanitized public API representation.
 */
export function formatPublicComment(comment) {
  if (!comment) {
    return null;
  }

  return {
    id: String(comment._id ?? comment.id),
    issue: String(comment.issue?._id ?? comment.issue),
    author: formatAuthorSummary(comment.author),
    content: comment.content,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  };
}

export const Comment = mongoose.models.Comment ?? mongoose.model('Comment', commentSchema);
