import { ApiError } from '../utils/ApiError.js';

/**
 * Forward unmatched routes to the centralized error handler as HTTP 404.
 */
export function notFound(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}
