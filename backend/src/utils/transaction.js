import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';

/**
 * Convert a 24-hex ObjectId string to a Mongoose ObjectId when valid.
 */
export function toObjectIdIfValid(value) {
  if (value instanceof mongoose.Types.ObjectId) {
    return value;
  }
  if (typeof value === 'string' && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  return value;
}

/**
 * Extract the stringifiable raw ID from a scalar ID or populated subdocument.
 */
export function extractEntityId(value) {
  if (value && typeof value === 'object' && '_id' in value) {
    return value._id;
  }
  return value;
}

/**
 * Bind an active ClientSession to a Mongoose query when supported.
 */
export function bindSession(query, session) {
  if (session && query && typeof query.session === 'function') {
    return query.session(session);
  }
  return query;
}

/**
 * Execute an asynchronous database workflow inside a MongoDB multi-document transaction.
 * Does not fall back silently to non-transactional writes if transactions are unavailable.
 */
export async function runInTransaction(operation, options = {}) {
  if (typeof operation !== 'function') {
    throw new TypeError('runInTransaction requires a callback function');
  }

  const connection = 'connection' in options ? options.connection : mongoose.connection;
  if (!connection || typeof connection.startSession !== 'function' || connection.readyState === 0) {
    throw new ApiError(500, 'MongoDB transaction sessions are not available');
  }

  const session = await connection.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Create a dependency-injectable transaction runner for services and tests.
 */
export function createTransactionRunner(defaultOptions = {}) {
  return (operation, callOptions = {}) =>
    runInTransaction(operation, { ...defaultOptions, ...callOptions });
}
