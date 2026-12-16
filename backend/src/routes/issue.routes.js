import { Router } from 'express';
import { createIssueController } from '../controllers/issue.controller.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { createIssueService } from '../services/issue.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  assignIssueSchema,
  createIssueSchema,
  issueIdParamsSchema,
  listIssuesQuerySchema,
  updateIssueSchema,
  updateIssueStatusSchema,
} from '../validators/issue.validator.js';

/**
 * Create /api/issues routes with dependency injection for testing.
 */
export function createIssueRouter({
  env,
  IssueModel,
  UserModel,
  CommentModel,
  ActivityLogModel,
  runTransactionFn,
  issueService = createIssueService({
    IssueModel,
    UserModel,
    CommentModel,
    ActivityLogModel,
    runTransactionFn,
  }),
  authenticateMiddleware = createAuthenticate({ env, UserModel }),
} = {}) {
  const router = Router();
  const controller = createIssueController({ issueService });

  router.post(
    '/',
    authenticateMiddleware,
    validate(createIssueSchema, 'body'),
    asyncHandler(controller.createIssue),
  );
  router.get(
    '/',
    authenticateMiddleware,
    validate(listIssuesQuerySchema, 'query'),
    asyncHandler(controller.listIssues),
  );
  router.get(
    '/:id',
    authenticateMiddleware,
    validate(issueIdParamsSchema, 'params'),
    asyncHandler(controller.getIssueById),
  );
  router.patch(
    '/:id',
    authenticateMiddleware,
    validate(issueIdParamsSchema, 'params'),
    validate(updateIssueSchema, 'body'),
    asyncHandler(controller.updateIssue),
  );
  router.patch(
    '/:id/assign',
    authenticateMiddleware,
    authorize('admin'),
    validate(issueIdParamsSchema, 'params'),
    validate(assignIssueSchema, 'body'),
    asyncHandler(controller.assignIssue),
  );
  router.patch(
    '/:id/status',
    authenticateMiddleware,
    validate(issueIdParamsSchema, 'params'),
    validate(updateIssueStatusSchema, 'body'),
    asyncHandler(controller.updateIssueStatus),
  );
  router.delete(
    '/:id',
    authenticateMiddleware,
    authorize('admin'),
    validate(issueIdParamsSchema, 'params'),
    asyncHandler(controller.deleteIssue),
  );

  return router;
}
