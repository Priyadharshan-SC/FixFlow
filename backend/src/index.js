import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './config/env.js';
import {
  connectDatabase,
  disconnectDatabase,
  sanitizeDatabaseMessage,
} from './config/database.js';
import { createApp } from './app.js';
import { createGracefulShutdown } from './utils/gracefulShutdown.js';

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }

  try {
    const entryPath = fs.realpathSync(path.resolve(process.argv[1]));
    const modulePath = fs.realpathSync(fileURLToPath(import.meta.url));
    if (process.platform === 'win32') {
      return entryPath.toLowerCase() === modulePath.toLowerCase();
    }
    return entryPath === modulePath;
  } catch {
    return false;
  }
}

/**
 * Validate environment, connect to MongoDB, start HTTP server, and bind shutdown signals.
 */
export async function startServer({
  env,
  connectDb = connectDatabase,
  disconnectDb = disconnectDatabase,
  buildApp = createApp,
  logger = console,
  registerSignals = true,
} = {}) {
  const resolvedEnv = env ?? loadEnv();

  await connectDb(resolvedEnv.MONGO_URI, { logger });

  const app = buildApp({ env: resolvedEnv, logger });

  const server = await new Promise((resolve, reject) => {
    const httpServer = app.listen(resolvedEnv.PORT, () => {
      logger.info(
        `[server] FixFlow backend (Phase 5) listening on port ${resolvedEnv.PORT} in ${resolvedEnv.NODE_ENV} mode`,
      );
      resolve(httpServer);
    });

    httpServer.once('error', (err) => {
      reject(err);
    });
  });

  const shutdown = createGracefulShutdown({
    server,
    disconnectDatabase: disconnectDb,
    logger,
  });

  if (registerSignals) {
    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));
  }

  return { server, app, env: resolvedEnv, shutdown };
}

if (isExecutedDirectly()) {
  startServer().catch((err) => {
    console.error(`[startup] Backend failed to start: ${sanitizeDatabaseMessage(err?.message)}`);
    process.exit(1);
  });
}
