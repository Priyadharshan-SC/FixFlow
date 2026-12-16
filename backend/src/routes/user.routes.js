import { Router } from 'express';
import { createUserController } from '../controllers/user.controller.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { createUserService } from '../services/user.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listDevelopersQuerySchema } from '../validators/issue.validator.js';

/**
 * Create /api/users routes (admin-only developer directory).
 */
export function createUserRouter({
  env,
  UserModel,
  userService = createUserService({ UserModel }),
  authenticateMiddleware = createAuthenticate({ env, UserModel }),
} = {}) {
  const router = Router();
  const controller = createUserController({ userService });

  router.get(
    '/developers',
    authenticateMiddleware,
    authorize('admin'),
    validate(listDevelopersQuerySchema, 'query'),
    asyncHandler(controller.listDevelopers),
  );

  return router;
}
