import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
  99: 'uninitialized',
};

let listenersRegistered = false;

/**
 * Strip embedded userinfo credentials from any MongoDB URI that may appear in an error string.
 */
export function sanitizeDatabaseMessage(message) {
  if (typeof message !== 'string') {
    return 'Database operation failed';
  }
  return message.replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, '$1[redacted]@');
}

function registerConnectionListeners(logger = console) {
  if (listenersRegistered) {
    return;
  }

  mongoose.connection.on('connected', () => {
    logger.info('[database] MongoDB connection established');
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('[database] MongoDB connection disconnected');
  });

  mongoose.connection.on('error', (err) => {
    logger.error(`[database] MongoDB connection error: ${sanitizeDatabaseMessage(err?.message)}`);
  });

  listenersRegistered = true;
}

/**
 * Return current Mongoose connection readiness state.
 * Note: This reflects Mongoose driver connection state, not a live database ping/query.
 */
export function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState;
  const state = READY_STATE_LABELS[readyState] ?? 'disconnected';

  return {
    isConnected: readyState === 1,
    state: state === 'uninitialized' ? 'disconnected' : state,
    readyState,
  };
}

/**
 * Connect to local MongoDB or MongoDB Atlas before starting HTTP traffic.
 */
export async function connectDatabase(mongoUri, options = {}) {
  if (!mongoUri || typeof mongoUri !== 'string') {
    throw new Error('A valid MONGO_URI string is required to connect to MongoDB');
  }

  const logger = options.logger ?? console;
  registerConnectionListeners(logger);

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: options.serverSelectionTimeoutMS ?? 10000,
      connectTimeoutMS: options.connectTimeoutMS ?? 15000,
      socketTimeoutMS: options.socketTimeoutMS ?? 45000,
    });
    return mongoose.connection;
  } catch (err) {
    const safeMessage = sanitizeDatabaseMessage(err?.message);
    const sanitizedError = new Error(`Failed to connect to MongoDB: ${safeMessage}`);
    sanitizedError.cause = err;
    throw sanitizedError;
  }
}

/**
 * Disconnect Mongoose cleanly during graceful server shutdown.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
