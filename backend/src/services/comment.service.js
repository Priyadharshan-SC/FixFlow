import { ACTIVITY_ACTIONS } from '../constants/activity.constants.js';
import { buildPaginationMeta } from '../constants/issue.constants.js';
import { Comment, formatPublicComment } from '../models/Comment.js';
import { Issue } from '../models/Issue.js';
import { ApiError } from '../utils/ApiError.js';
import {
  bindSession,
  createTransactionRunner,
  toObjectIdIfValid,
} from '../utils/transaction.js';
import { createActivityService } from './activity.service.js';

async function findPopulatedComment(CommentModel, id, session) {
  let query = CommentModel.findById(id);
  query = bindSession(query, session);
  if (query && typeof query.populate === 'function') {
    query = query.populate('author', 'name role');
  }
  return query;
}

/**
 * Create the comment service with transactional activity creation and parent-document contention locking.
 */
export function createCommentService({
  CommentModel = Comment,
  IssueModel = Issue,
  ActivityLogModel,
  UserModel,
  activityService = createActivityService({ ActivityLogModel, IssueModel, UserModel }),
  runTransactionFn = createTransactionRunner(),
  afterCommentWriteFn,
} = {}) {
  async function addComment({ id, content, actor }) {
    const cleanContent = content.trim();
    const actorId = toObjectIdIfValid(actor.id);

    const createdComment = await runTransactionFn(async (session) => {
      // Increment hidden commentRevision inside the transaction so concurrent issue deletion contentions serialize cleanly
      const issue = await IssueModel.findOneAndUpdate(
        { _id: id },
        { $inc: { commentRevision: 1 } },
        { session, returnDocument: 'after', timestamps: false },
      );

      if (!issue) {
        throw new ApiError(404, 'Issue not found');
      }

      const createdResult = await CommentModel.create(
        [
          {
            issue: issue._id,
            author: actorId,
            content: cleanContent,
          },
        ],
        { session },
      );

      const commentDoc = Array.isArray(createdResult) ? createdResult[0] : createdResult;

      if (typeof afterCommentWriteFn === 'function') {
        await afterCommentWriteFn({ issue, comment: commentDoc, session });
      }

      await activityService.recordActivity({
        issue: issue._id,
        issueId: issue.issueId,
        actor: actorId,
        action: ACTIVITY_ACTIONS.COMMENT_ADDED,
        changes: [],
        comment: commentDoc._id,
        session,
      });

      const populated = await findPopulatedComment(CommentModel, commentDoc._id, session);
      return formatPublicComment(populated ?? commentDoc);
    });

    return createdComment;
  }

  async function listComments({ id, query }) {
    const existingIssue = await IssueModel.findById(id).select('_id');
    if (!existingIssue) {
      throw new ApiError(404, 'Issue not found');
    }

    const { page, limit } = query;
    const skip = (page - 1) * limit;
    const filter = { issue: toObjectIdIfValid(id) };

    const [comments, totalItems] = await Promise.all([
      CommentModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .populate('author', 'name role'),
      CommentModel.countDocuments(filter),
    ]);

    return {
      comments: comments.map(formatPublicComment),
      pagination: buildPaginationMeta(page, limit, totalItems),
    };
  }

  return {
    addComment,
    listComments,
  };
}
