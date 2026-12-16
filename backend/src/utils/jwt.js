import jwt from 'jsonwebtoken';
import { ApiError } from './ApiError.js';

export const JWT_ALGORITHM = 'HS256';
export const JWT_ISSUER = 'fixflow-api';
export const JWT_AUDIENCE = 'fixflow-client';

/**
 * Sign a scoped HS256 JWT access token carrying only the user subject and standard claims.
 */
export function signAccessToken({ userId, secret, expiresIn = '1h' }) {
  if (!userId) {
    throw new Error('userId is required to sign an access token');
  }
  if (!secret || typeof secret !== 'string') {
    throw new Error('JWT secret is required to sign an access token');
  }

  return jwt.sign({}, secret, {
    algorithm: JWT_ALGORITHM,
    subject: String(userId),
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn,
  });
}

/**
 * Verify a JWT access token enforcing HS256 algorithm, issuer, audience, and non-empty subject.
 */
export function verifyAccessToken({ token, secret }) {
  if (!token || typeof token !== 'string') {
    throw new ApiError(401, 'Authentication token is required');
  }
  if (!secret || typeof secret !== 'string') {
    throw new Error('JWT secret is required to verify an access token');
  }

  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    if (!decoded || typeof decoded !== 'object' || typeof decoded.sub !== 'string' || !decoded.sub) {
      throw new ApiError(401, 'Invalid authentication token');
    }

    return decoded;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err?.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Authentication token has expired');
    }
    throw new ApiError(401, 'Invalid authentication token');
  }
}
