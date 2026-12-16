import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import {
  connectDatabase,
  disconnectDatabase,
  getDatabaseStatus,
} from '../src/config/database.js';
import { loadEnv } from '../src/config/env.js';
import { createAuthenticate } from '../src/middleware/authenticate.js';
import { authorize } from '../src/middleware/authorize.js';
import { createErrorHandler } from '../src/middleware/errorHandler.js';
import { User } from '../src/models/User.js';
import { createAuthService } from '../src/services/auth.service.js';
import { createApp } from '../src/app.js';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/utils/jwt.js';

function buildTestEmail(prefix, runId) {
  return `fixflow.${prefix}.${runId}@integration.test`;
}

function generateEphemeralPassword() {
  return `Fx_${crypto.randomBytes(12).toString('base64url')}!1`;
}

describe('Phase 3 Live MongoDB Atlas Integration Suite', () => {
  const runId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const createdEmails = [];
  let env;
  let conn;
  let server;
  let baseUrl;
  let rbacServer;
  let rbacBaseUrl;

  before(async () => {
    env = loadEnv();
    conn = await connectDatabase(env.MONGO_URI);
    await User.init();

    const app = createApp({
      env,
      registerRateLimitOptions: { limit: 100, windowMs: 60_000 },
      loginRateLimitOptions: { limit: 100, windowMs: 60_000 },
    });
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Isolated test-only server exercising real authenticate + authorize against live Atlas users
    const rbacApp = express();
    const authenticate = createAuthenticate({ env });
    rbacApp.get('/rbac/admin', authenticate, authorize('admin'), (req, res) =>
      res.status(200).json({ success: true, role: req.user.role }),
    );
    rbacApp.get('/rbac/dev', authenticate, authorize('admin', 'developer'), (req, res) =>
      res.status(200).json({ success: true, role: req.user.role }),
    );
    rbacApp.use(createErrorHandler({ nodeEnv: env.NODE_ENV }));
    rbacServer = await new Promise((resolve) => {
      const s = rbacApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    rbacBaseUrl = `http://127.0.0.1:${rbacServer.address().port}`;
  });

  after(async () => {
    try {
      if (createdEmails.length > 0 && getDatabaseStatus().isConnected) {
        await User.deleteMany({ email: { $in: createdEmails } });
      }
      if (rbacServer) {
        await new Promise((resolve) => {
          rbacServer.close(() => resolve());
          rbacServer.closeIdleConnections?.();
        });
      }
      if (server) {
        await new Promise((resolve) => {
          server.close(() => resolve());
          server.closeIdleConnections?.();
        });
      }
    } finally {
      await disconnectDatabase();
    }
  });

  it('connects to MongoDB Atlas, verifies ping and unique email index, and runs full auth lifecycle', async () => {
    // 1. Ping database
    const ping = await conn.db.admin().command({ ping: 1 });
    assert.equal(ping.ok, 1);

    // 2. Verify unique email index exists
    const indexes = await User.collection.indexes();
    const emailIndex = indexes.find((idx) => idx.key && idx.key.email === 1);
    assert.ok(emailIndex);
    assert.equal(emailIndex.unique, true);

    // 3. Register temporary developer
    const devEmail = buildTestEmail('dev', runId);
    const devPassword = generateEphemeralPassword();
    createdEmails.push(devEmail);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Integration Dev',
        email: devEmail,
        password: devPassword,
      }),
    });
    const regBody = await regRes.json();
    assert.equal(regRes.status, 201);
    assert.equal(regBody.data.user.role, 'developer');
    assert.equal('password' in regBody.data.user, false);

    // 4. Confirm user exists in MongoDB and stored password is a bcrypt hash
    const dbDev = await User.findOne({ email: devEmail }).select('+password');
    assert.ok(dbDev);
    assert.notEqual(dbDev.password, devPassword);
    assert.equal(dbDev.password.startsWith('$2'), true);

    // 5. Reject duplicate registration (HTTP 409)
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate Dev',
        email: devEmail.toUpperCase(),
        password: devPassword,
      }),
    });
    assert.equal(dupRes.status, 409);

    // 6. Reject attempted admin registration via public endpoint (HTTP 400)
    const adminBypassEmail = buildTestEmail('bypass', runId);
    const adminAttemptRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Unauthorized Admin',
        email: adminBypassEmail,
        password: generateEphemeralPassword(),
        role: 'admin',
      }),
    });
    assert.equal(adminAttemptRes.status, 400);
    assert.equal(await User.findOne({ email: adminBypassEmail }), null);

    // 7. Login with correct password & reject incorrect password
    const loginOkRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: devEmail, password: devPassword }),
    });
    const loginOkBody = await loginOkRes.json();
    assert.equal(loginOkRes.status, 200);
    const devToken = loginOkBody.data.token;
    assert.equal(typeof devToken, 'string');

    const loginBadRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: devEmail, password: generateEphemeralPassword() }),
    });
    assert.equal(loginBadRes.status, 401);

    // 8. Access GET /api/auth/me with valid token & reject missing/malformed/expired tokens
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    const meBody = await meRes.json();
    assert.equal(meRes.status, 200);
    assert.equal(meBody.data.user.email, devEmail);

    assert.equal((await fetch(`${baseUrl}/api/auth/me`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Authorization: 'Bearer malformed.token.value' },
        })
      ).status,
      401,
    );
    const expiredToken = jwt.sign({}, env.JWT_SECRET, {
      algorithm: 'HS256',
      subject: String(dbDev._id),
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: -10,
    });
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${expiredToken}` },
        })
      ).status,
      401,
    );

    // 9. Create temporary administrator using shared admin creation logic & test RBAC
    const adminEmail = buildTestEmail('admin', runId);
    const adminPassword = generateEphemeralPassword();
    createdEmails.push(adminEmail);

    const authService = createAuthService({ env });
    const adminSeedResult = await authService.createAdminAccount({
      name: 'Integration Admin',
      email: adminEmail,
      password: adminPassword,
    });
    assert.equal(adminSeedResult.created, true);
    assert.equal(adminSeedResult.user.role, 'admin');

    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    const adminLoginBody = await adminLoginRes.json();
    assert.equal(adminLoginRes.status, 200);
    const adminToken = adminLoginBody.data.token;

    // Admin allowed on /rbac/admin, developer rejected (403), both allowed on /rbac/dev
    assert.equal(
      (
        await fetch(`${rbacBaseUrl}/rbac/admin`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${rbacBaseUrl}/rbac/admin`, {
          headers: { Authorization: `Bearer ${devToken}` },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${rbacBaseUrl}/rbac/dev`, {
          headers: { Authorization: `Bearer ${devToken}` },
        })
      ).status,
      200,
    );

    // 10. Clean up temporary test users explicitly and verify removal
    const delResult = await User.deleteMany({ email: { $in: createdEmails } });
    assert.equal(delResult.deletedCount, 2);
    assert.equal(await User.countDocuments({ email: { $in: createdEmails } }), 0);
  });
});
