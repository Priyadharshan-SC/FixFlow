import { Router } from 'express';
import { createCommentController } from '../controllers/comment.controller.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { createCommentService } from '../services/comment.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createCommentSchema,
  listCommentsQuerySchema,
} from '../validators/comment.validator.js';
import { issueIdParamsSchema } from '../validators/issue.validator.js';

/**
 * Create /api/issues/:id/comments routes.
 */
export function createCommentRouter({
  env,
  CommentModel,
  IssueModel,
  ActivityLogModel,
  UserModel,
  runTransactionFn,
  commentService = createCommentService({
    CommentModel,
    IssueModel,
    ActivityLogModel,
    UserModel,
    runTransactionFn,
  }),
  authenticateMiddleware = createAuthenticate({ env, UserModel }),
} = {}) {
  const router = Router();
  const controller = createCommentController({ commentService });

  router.post(
    '/:id/comments',
    authenticateMiddleware,
    validate(issueIdParamsSchema, 'params'),
    validate(createCommentSchema, 'body'),
    asyncHandler(controller.addComment),
  );

  router.get(
    '/:id/comments',
    authenticateMiddleware,
    validate(issueIdParamsSchema, 'params'),
    validate(listCommentsQuerySchema, 'query'),
    asyncHandler(controller.listComments),
  );

  return router;
}
