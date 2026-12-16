import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import {
  createLoginRateLimiter,
  createRegisterRateLimiter,
} from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { createAuthService } from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';

/**
 * Create authentication routes with dependency injection for unit and integration testing.
 */
export function createAuthRouter({
  env,
  UserModel,
  authService = createAuthService({ env, UserModel }),
  authenticateMiddleware = createAuthenticate({ env, UserModel }),
  registerRateLimitOptions,
  loginRateLimitOptions,
} = {}) {
  const router = Router();
  const controller = createAuthController({ authService });

  const registerLimiter = createRegisterRateLimiter(registerRateLimitOptions);
  const loginLimiter = createLoginRateLimiter(loginRateLimitOptions);

  router.post('/register', registerLimiter, validate(registerSchema), asyncHandler(controller.register));
  router.post('/login', loginLimiter, validate(loginSchema), asyncHandler(controller.login));
  router.get('/me', authenticateMiddleware, asyncHandler(controller.getMe));

  return router;
}
