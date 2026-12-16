import { Router } from 'express';
import { createActivityController } from '../controllers/activity.controller.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { createActivityService } from '../services/activity.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listIssueActivityQuerySchema } from '../validators/activity.validator.js';
import { issueIdParamsSchema } from '../validators/issue.validator.js';

/**
 * Create /api/issues/:id/activity routes.
 */
export function createActivityRouter({
  env,
  ActivityLogModel,
  IssueModel,
  UserModel,
  activityService = createActivityService({
    ActivityLogModel,
    IssueModel,
    UserModel,
  }),
  authenticateMiddleware = createAuthenticate({ env, UserModel }),
} = {}) {
  const router = Router();
  const controller = createActivityController({ activityService });

  router.get(
    '/:id/activity',
    authenticateMiddleware,
    validate(issueIdParamsSchema, 'params'),
    validate(listIssueActivityQuerySchema, 'query'),
    asyncHandler(controller.getIssueActivity),
  );

  return router;
}
