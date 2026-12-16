import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeDatabaseMessage } from '../src/config/database.js';
import { validateEnv } from '../src/config/env.js';
import { startServer } from '../src/index.js';
import { createGracefulShutdown } from '../src/utils/gracefulShutdown.js';

const silentLogger = {
  info() {},
  warn() {},
  error() {},
};

describe('Graceful shutdown, startup failure, and credential sanitization', () => {
  it('closes HTTP server, disconnects database, and exits with code 0 on clean signal', async () => {
    const calls = [];
    const mockServer = {
      close(cb) {
        calls.push('server.close');
        cb();
      },
      closeIdleConnections() {
        calls.push('server.closeIdleConnections');
      },
    };
    const mockDisconnect = async () => {
      calls.push('disconnectDatabase');
    };
    let exitCode;

    const shutdown = createGracefulShutdown({
      server: mockServer,
      disconnectDatabase: mockDisconnect,
      timeoutMs: 2000,
      exit: (code) => {
        exitCode = code;
      },
      logger: silentLogger,
    });

    await shutdown('SIGINT');
    await shutdown('SIGTERM');

    assert.equal(exitCode, 0);
    assert.deepEqual(calls, ['server.close', 'server.closeIdleConnections', 'disconnectDatabase']);
  });

  it('exits with code 1 when database disconnection fails during shutdown', async () => {
    const mockServer = {
      close(cb) {
        cb();
      },
    };
    let exitCode;

    const shutdown = createGracefulShutdown({
      server: mockServer,
      disconnectDatabase: async () => {
        throw new Error('disconnect failed');
      },
      timeoutMs: 2000,
      exit: (code) => {
        exitCode = code;
      },
      logger: silentLogger,
    });

    await shutdown('SIGTERM');
    assert.equal(exitCode, 1);
  });

  it('forces exit with code 1 if shutdown exceeds timeout', async () => {
    const mockServer = {
      close() {
        // Intentionally never invoke callback to simulate hung connections
      },
    };
    let exitCode;

    const shutdown = createGracefulShutdown({
      server: mockServer,
      disconnectDatabase: async () => {},
      timeoutMs: 25,
      exit: (code) => {
        exitCode = code;
      },
      logger: silentLogger,
    });

    shutdown('SIGINT');
    await new Promise((resolve) => setTimeout(resolve, 60));

    assert.equal(exitCode, 1);
  });

  it('aborts startup before opening HTTP port when database connection fails', async () => {
    let buildAppCalled = false;
    const testEnv = validateEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
      JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase3_123456!',
    });

    await assert.rejects(
      () =>
        startServer({
          env: testEnv,
          connectDb: async () => {
            throw new Error('Database unreachable');
          },
          buildApp: () => {
            buildAppCalled = true;
          },
          logger: silentLogger,
          registerSignals: false,
        }),
      /Database unreachable/,
    );

    assert.equal(buildAppCalled, false);
  });

  it('redacts MongoDB credentials in error messages', () => {
    const raw =
      'Failed connecting to mongodb+srv://alice:SuperSecret123@cluster0.mongodb.net/fixflow?retryWrites=true';
    const sanitized = sanitizeDatabaseMessage(raw);

    assert.equal(sanitized.includes('SuperSecret123'), false);
    assert.equal(sanitized.includes('alice:'), false);
    assert.match(sanitized, /mongodb\+srv:\/\/\[redacted\]@cluster0\.mongodb\.net\/fixflow/);
  });
});
