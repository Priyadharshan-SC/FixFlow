import { Router } from 'express';
import { createHealthController } from '../controllers/health.controller.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Create health-check routes without triggering database connections at import time.
 */
export function createHealthRouter({ getDatabaseStatus } = {}) {
  const router = Router();
  const { getHealth } = createHealthController({ getDatabaseStatus });

  router.get('/', asyncHandler(getHealth));

  return router;
}

export default createHealthRouter();
