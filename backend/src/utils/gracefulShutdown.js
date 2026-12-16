const defaultExit = (code) => {
  if (code === 0) {
    // Allow closing libuv/MongoDB driver handles to drain cleanly on Windows before exiting.
    process.exitCode = 0;
    return;
  }
  process.exit(code);
};

/**
 * Build a signal-safe graceful shutdown handler with a bounded timeout.
 */
export function createGracefulShutdown({
  server,
  disconnectDatabase,
  timeoutMs = 10000,
  exit = defaultExit,
  logger = console,
}) {
  let isShuttingDown = false;

  return async function shutdown(signal) {
    if (isShuttingDown) {
      logger.warn(`[server] Shutdown already in progress; ignoring ${signal}`);
      return;
    }
    isShuttingDown = true;

    logger.info(`[server] Received ${signal}. Starting graceful shutdown...`);

    const forceTimer = setTimeout(() => {
      logger.error(`[server] Graceful shutdown timed out after ${timeoutMs}ms; forcing exit`);
      exit(1);
    }, timeoutMs);

    if (typeof forceTimer.unref === 'function') {
      forceTimer.unref();
    }

    try {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((err) => {
            if (err) {
              reject(err);
              return;
            }
            resolve();
          });

          if (typeof server.closeIdleConnections === 'function') {
            server.closeIdleConnections();
          }
        });
        logger.info('[server] HTTP server closed');
      }

      if (typeof disconnectDatabase === 'function') {
        await disconnectDatabase();
        logger.info('[database] MongoDB disconnected');
      }

      clearTimeout(forceTimer);
      exit(0);
    } catch (err) {
      clearTimeout(forceTimer);
      logger.error(`[server] Error during graceful shutdown: ${err?.message ?? 'Unknown error'}`);
      exit(1);
    }
  };
}
