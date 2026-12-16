import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { getDatabaseStatus } from '../src/config/database.js';
import { validateEnv } from '../src/config/env.js';
import { createErrorHandler } from '../src/middleware/errorHandler.js';
import { notFound } from '../src/middleware/notFound.js';
import { ApiError } from '../src/utils/ApiError.js';
import { asyncHandler } from '../src/utils/asyncHandler.js';

async function startTestServer(app) {
  const server = await new Promise((resolve) => {
    const httpServer = app.listen(0, '127.0.0.1', () => resolve(httpServer));
  });
  const address = server.address();
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

async function stopTestServer(server) {
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe('Express application (mocked database state, no live DB)', () => {
  const testEnv = validateEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase3_123456!',
  });

  it('does not establish a database connection when app.js is imported', () => {
    const status = getDatabaseStatus();
    assert.equal(status.isConnected, false);
  });

  describe('Core routes, health check, CORS, security headers, and error responses', () => {
    let dbState = { isConnected: true, state: 'connected' };
    let server;
    let baseUrl;

    before(async () => {
      const app = createApp({
        env: testEnv,
        getDatabaseStatus: () => dbState,
      });
      ({ server, baseUrl } = await startTestServer(app));
    });

    after(async () => {
      await stopTestServer(server);
    });

    it('preserves GET / startup check with phase updated to 5', async () => {
      const res = await fetch(`${baseUrl}/`);
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.deepEqual(body, {
        name: 'FixFlow API',
        phase: 5,
        status: 'running',
      });
    });

    it('returns HTTP 200 and expected contract for GET /api/health when database is connected', async () => {
      dbState = { isConnected: true, state: 'connected' };
      const res = await fetch(`${baseUrl}/api/health`);
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.equal(body.message, 'FixFlow API is healthy');
      assert.equal(body.data.application, 'FixFlow');
      assert.equal(body.data.status, 'healthy');
      assert.equal(body.data.database, 'connected');
      assert.equal(typeof body.data.uptime, 'number');
      assert.equal(body.data.uptime >= 0, true);
      assert.equal(Number.isNaN(Date.parse(body.data.timestamp)), false);
    });

    it('returns HTTP 503 for GET /api/health when database is unavailable', async () => {
      dbState = { isConnected: false, state: 'disconnected' };
      const res = await fetch(`${baseUrl}/api/health`);
      const body = await res.json();

      assert.equal(res.status, 503);
      assert.equal(body.success, false);
      assert.equal(body.message, 'FixFlow API is unhealthy');
      assert.equal(body.data.application, 'FixFlow');
      assert.equal(body.data.status, 'unhealthy');
      assert.equal(body.data.database, 'disconnected');
      assert.equal(typeof body.data.uptime, 'number');
      assert.equal(Number.isNaN(Date.parse(body.data.timestamp)), false);
    });

    it('returns standardized HTTP 404 for unknown routes', async () => {
      const res = await fetch(`${baseUrl}/api/does-not-exist`);
      const body = await res.json();

      assert.equal(res.status, 404);
      assert.equal(body.success, false);
      assert.equal(body.message, 'Route not found: GET /api/does-not-exist');
    });

    it('returns standardized HTTP 400 on malformed JSON payload', async () => {
      const res = await fetch(`${baseUrl}/api/health`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"broken": ',
      });
      const body = await res.json();

      assert.equal(res.status, 400);
      assert.deepEqual(body, {
        success: false,
        message: 'Invalid JSON payload',
      });
    });

    it('sets Helmet security headers and removes X-Powered-By', async () => {
      const res = await fetch(`${baseUrl}/`);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
      assert.equal(res.headers.get('x-powered-by'), null);
    });

    it('allows configured CLIENT_URL origin and rejects disallowed origins via CORS', async () => {
      const allowedRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'http://localhost:5173' },
      });
      assert.equal(allowedRes.headers.get('access-control-allow-origin'), 'http://localhost:5173');
      assert.equal(allowedRes.headers.get('access-control-allow-credentials'), 'true');

      const blockedRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://evil.example.com' },
      });
      const blockedBody = await blockedRes.json();
      assert.equal(blockedRes.status, 403);
      assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
      assert.deepEqual(blockedBody, {
        success: false,
        message: 'Origin not allowed by CORS',
      });
    });
  });

  describe('Rate limiting and health check exemption', () => {
    let server;
    let baseUrl;

    before(async () => {
      const app = createApp({
        env: testEnv,
        getDatabaseStatus: () => ({ isConnected: true, state: 'connected' }),
        rateLimitOptions: { windowMs: 60_000, limit: 2 },
      });
      ({ server, baseUrl } = await startTestServer(app));
    });

    after(async () => {
      await stopTestServer(server);
    });

    it('rate-limits general /api routes while keeping /api/health accessible', async () => {
      const first = await fetch(`${baseUrl}/api/other`);
      assert.equal(first.status, 404);
      assert.ok(first.headers.get('ratelimit'));

      const second = await fetch(`${baseUrl}/api/other`);
      assert.equal(second.status, 404);

      const third = await fetch(`${baseUrl}/api/other`, { headers: { Origin: 'http://localhost:5173' } });
      const thirdBody = await third.json();
      assert.equal(third.status, 429);
      assert.ok(Number(third.headers.get('retry-after')) > 0);
      assert.match(third.headers.get('access-control-expose-headers') ?? '', /retry-after/i);
      assert.deepEqual(thirdBody, {
        success: false,
        message: 'Too many requests, please try again later.',
      });

      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
    });
  });

  describe('Centralized error handling and async error propagation', () => {
    it('propagates async errors via asyncHandler and hides internal details in production', async () => {
      const prodApp = express();
      prodApp.get(
        '/boom',
        asyncHandler(async () => {
          throw new Error('Unexpected database failure at mongodb+srv://admin:secret@cluster');
        }),
      );
      prodApp.get(
        '/api-error',
        asyncHandler(async () => {
          throw new ApiError(422, 'Invalid issue transition');
        }),
      );
      prodApp.get(
        '/zod-error',
        asyncHandler(async () => {
          z.object({ title: z.string().min(3) }).parse({ title: 'a' });
        }),
      );
      prodApp.use(notFound);
      prodApp.use(createErrorHandler({ nodeEnv: 'production', logger: { error() {} } }));

      const { server, baseUrl } = await startTestServer(prodApp);
      try {
        const boomRes = await fetch(`${baseUrl}/boom`);
        const boomBody = await boomRes.json();
        assert.equal(boomRes.status, 500);
        assert.deepEqual(boomBody, {
          success: false,
          message: 'Internal server error',
        });
        assert.equal(JSON.stringify(boomBody).includes('secret'), false);
        assert.equal('stack' in boomBody, false);

        const apiErrRes = await fetch(`${baseUrl}/api-error`);
        const apiErrBody = await apiErrRes.json();
        assert.equal(apiErrRes.status, 422);
        assert.deepEqual(apiErrBody, {
          success: false,
          message: 'Invalid issue transition',
        });

        const zodRes = await fetch(`${baseUrl}/zod-error`);
        const zodBody = await zodRes.json();
        assert.equal(zodRes.status, 400);
        assert.equal(zodBody.success, false);
        assert.equal(zodBody.message, 'Validation failed');
        assert.equal(Array.isArray(zodBody.errors), true);
        assert.equal(zodBody.errors[0].path, 'title');
      } finally {
        await stopTestServer(server);
      }
    });
  });
});
