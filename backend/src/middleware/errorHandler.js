import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { sanitizeDatabaseMessage } from '../config/database.js';

/**
 * Create centralized Express error-handling middleware with production-safe responses.
 */
export function createErrorHandler({ nodeEnv = 'development', logger = console } = {}) {
  return function errorHandler(err, req, res, _next) {
    let statusCode = 500;
    let message = 'Internal server error';
    let errors;

    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      statusCode = 400;
      message = 'Invalid JSON payload';
    } else if (err?.type === 'entity.parse.failed') {
      statusCode = 400;
      message = 'Invalid JSON payload';
    } else if (err?.type === 'entity.too.large' || err?.status === 413) {
      statusCode = 413;
      message = 'Request payload is too large';
    } else if (err instanceof ZodError || err?.name === 'ZodError') {
      statusCode = 400;
      message = 'Validation failed';
      errors = Array.isArray(err.issues)
        ? err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          }))
        : undefined;
    } else if (err instanceof ApiError) {
      statusCode = err.statusCode || 500;
      if (nodeEnv === 'production' && !err.isOperational && statusCode >= 500) {
        message = 'Internal server error';
      } else {
        message = err.message;
        errors = err.errors;
      }
    } else if (err?.name === 'ValidationError') {
      statusCode = 400;
      message = 'Database validation error';
    } else if (err?.name === 'CastError') {
      statusCode = 400;
      message = 'Invalid resource identifier';
    } else if (err?.code === 11000) {
      statusCode = 409;
      message = 'Resource already exists';
    } else {
      statusCode = Number.isInteger(err?.statusCode) && err.statusCode >= 400 ? err.statusCode : 500;
      if (nodeEnv === 'production') {
        message = statusCode >= 500 ? 'Internal server error' : err?.message || 'Request failed';
      } else {
        message = err?.message || 'Internal server error';
      }
    }

    if (statusCode >= 500 && nodeEnv !== 'test') {
      const safeErrorMsg = sanitizeDatabaseMessage(err?.message);
      logger.error(`[error] ${req.method} ${req.originalUrl} -> ${statusCode}: ${safeErrorMsg}`);
      if (nodeEnv === 'development' && err?.stack) {
        logger.error(sanitizeDatabaseMessage(err.stack));
      }
    }

    const body = {
      success: false,
      message,
    };

    if (errors !== undefined) {
      body.errors = errors;
    }

    res.status(statusCode).json(body);
  };
}

export const errorHandler = createErrorHandler();
