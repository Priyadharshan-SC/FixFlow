import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { ApiError } from './ApiError.js';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_BYTES = 72;
export const DEFAULT_SALT_ROUNDS = 12;

let cachedDummyHashPromise;

/**
 * Validate password type, minimum character length, and bcrypt's 72-byte UTF-8 ceiling.
 * Does not trim or mutate the input password.
 */
export function validatePasswordStrength(password) {
  if (typeof password !== 'string') {
    throw new ApiError(400, 'Password must be a string');
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new ApiError(400, `Password must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`);
  }
}

/**
 * Hash a validated plaintext password asynchronously with bcryptjs.
 */
export async function hashPassword(password, saltRounds = DEFAULT_SALT_ROUNDS) {
  validatePasswordStrength(password);
  return bcrypt.hash(password, saltRounds);
}

/**
 * Compare a candidate password against a stored bcrypt hash without silent trimming.
 */
export async function verifyPassword(candidatePassword, passwordHash) {
  if (typeof candidatePassword !== 'string' || typeof passwordHash !== 'string' || !passwordHash) {
    return false;
  }
  if (Buffer.byteLength(candidatePassword, 'utf8') > MAX_PASSWORD_BYTES) {
    return false;
  }
  return bcrypt.compare(candidatePassword, passwordHash);
}

/**
 * Lazily compute a random bcrypt hash for timing-safe dummy checks when an account is not found.
 */
export function getDummyPasswordHash(saltRounds = DEFAULT_SALT_ROUNDS) {
  if (!cachedDummyHashPromise) {
    const randomInput = crypto.randomBytes(24).toString('hex');
    cachedDummyHashPromise = bcrypt.hash(randomInput, saltRounds);
  }
  return cachedDummyHashPromise;
}
