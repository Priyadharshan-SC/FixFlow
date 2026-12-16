import rateLimit from 'express-rate-limit';

/**
 * Create a configurable API rate limiter with standardized JSON 429 responses.
 */
export function createRateLimiter(options = {}) {
  const defaultMessage = options.messageText ?? 'Too many requests, please try again later.';
  const { messageText: _ignored, ...rateLimitOptions } = options;

  return rateLimit({
    windowMs: rateLimitOptions.windowMs ?? 15 * 60 * 1000,
    limit: rateLimitOptions.limit ?? 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message: defaultMessage,
      });
    },
    ...rateLimitOptions,
  });
}

/**
 * Stricter rate limiter for public user registration (5 attempts per 15 minutes per IP).
 */
export function createRegisterRateLimiter(options = {}) {
  return createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    messageText: 'Too many registration attempts, please try again later.',
    ...options,
  });
}

/**
 * Stricter rate limiter for login attempts (10 attempts per 15 minutes per IP).
 */
export function createLoginRateLimiter(options = {}) {
  return createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    messageText: 'Too many login attempts, please try again later.',
    ...options,
  });
}
