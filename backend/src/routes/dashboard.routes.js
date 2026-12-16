import { Router } from 'express';
import { createDashboardController } from '../controllers/dashboard.controller.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { createDashboardService } from '../services/dashboard.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  dashboardActivityQuerySchema,
  dashboardStatsQuerySchema,
} from '../validators/dashboard.validator.js';

/**
 * Create /api/dashboard routes for team/personal stats and recent activity feed.
 */
export function createDashboardRouter({
  env,
  IssueModel,
  ActivityLogModel,
  UserModel,
  dashboardService = createDashboardService({
    IssueModel,
    ActivityLogModel,
    UserModel,
  }),
  authenticateMiddleware = createAuthenticate({ env, UserModel }),
} = {}) {
  const router = Router();
  const controller = createDashboardController({ dashboardService });

  router.get(
    '/stats',
    authenticateMiddleware,
    validate(dashboardStatsQuerySchema, 'query'),
    asyncHandler(controller.getStats),
  );

  router.get(
    '/activity',
    authenticateMiddleware,
    validate(dashboardActivityQuerySchema, 'query'),
    asyncHandler(controller.getRecentActivity),
  );

  return router;
}
