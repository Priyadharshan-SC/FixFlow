import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { validateEnv } from '../src/config/env.js';
import { createAuthenticate } from '../src/middleware/authenticate.js';
import { authorize } from '../src/middleware/authorize.js';
import { createErrorHandler } from '../src/middleware/errorHandler.js';
import { signAccessToken } from '../src/utils/jwt.js';
import { verifyPassword } from '../src/utils/password.js';
import { runSeedAdmin } from '../scripts/seedAdmin.js';

function createSeedTestUserModel() {
  const users = [];
  return {
    users,
    findOne(query) {
      const match = users.find((u) => u.email === query.email) ?? null;
      return Promise.resolve(match ? { ...match } : null);
    },
    findById(id) {
      const match = users.find((u) => String(u._id) === String(id)) ?? null;
      const chain = Promise.resolve(match ? { ...match } : null);
      chain.select = () => Promise.resolve(match ? { ...match } : null);
      return chain;
    },
    async create(data) {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        ...data,
      };
      users.push(created);
      return { ...created };
    },
  };
}

describe('Role-based authorization middleware', () => {
  const testEnv = validateEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
    JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase3_123456!',
  });

  it('enforces admin, developer, multi-role, missing-auth, and live DB role changes', async () => {
    const UserModel = createSeedTestUserModel();
    const adminUser = await UserModel.create({
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'hashed_password',
      role: 'admin',
    });
    const devUser = await UserModel.create({
      name: 'Dev User',
      email: 'dev@example.com',
      password: 'hashed_password',
      role: 'developer',
    });

    const authenticate = createAuthenticate({ env: testEnv, UserModel });
    const app = express();
    app.get('/admin-only', authenticate, authorize('admin'), (req, res) =>
      res.status(200).json({ ok: true, role: req.user.role }),
    );
    app.get('/dev-only', authenticate, authorize('developer'), (req, res) =>
      res.status(200).json({ ok: true, role: req.user.role }),
    );
    app.get('/shared', authenticate, authorize('admin', 'developer'), (req, res) =>
      res.status(200).json({ ok: true, role: req.user.role }),
    );
    app.get('/unauthenticated-authorize', authorize('admin'), (_req, res) =>
      res.status(200).json({ ok: true }),
    );
    app.use(createErrorHandler({ nodeEnv: 'test' }));

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    try {
      const adminToken = signAccessToken({ userId: adminUser._id, secret: testEnv.JWT_SECRET });
      const devToken = signAccessToken({ userId: devUser._id, secret: testEnv.JWT_SECRET });

      assert.equal(
        (await fetch(`${baseUrl}/admin-only`, { headers: { Authorization: `Bearer ${adminToken}` } }))
          .status,
        200,
      );
      assert.equal(
        (await fetch(`${baseUrl}/admin-only`, { headers: { Authorization: `Bearer ${devToken}` } }))
          .status,
        403,
      );
      assert.equal(
        (await fetch(`${baseUrl}/dev-only`, { headers: { Authorization: `Bearer ${devToken}` } }))
          .status,
        200,
      );
      assert.equal(
        (await fetch(`${baseUrl}/shared`, { headers: { Authorization: `Bearer ${adminToken}` } }))
          .status,
        200,
      );
      assert.equal(
        (await fetch(`${baseUrl}/shared`, { headers: { Authorization: `Bearer ${devToken}` } }))
          .status,
        200,
      );
      assert.equal((await fetch(`${baseUrl}/unauthenticated-authorize`)).status, 401);

      // Update database role and verify authorization uses the current DB role, not a stale token claim.
      const storedAdmin = UserModel.users.find((u) => String(u._id) === String(adminUser._id));
      storedAdmin.role = 'developer';
      assert.equal(
        (await fetch(`${baseUrl}/admin-only`, { headers: { Authorization: `Bearer ${adminToken}` } }))
          .status,
        403,
      );
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('Secure administrator creation (seedAdmin)', () => {
  const testEnv = validateEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
    JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase3_123456!',
  });

  const noopLogger = { info() {}, warn() {}, error() {} };

  it('creates an admin with hashed password and is idempotent on rerun', async () => {
    const UserModel = createSeedTestUserModel();
    let disconnected = false;

    const first = await runSeedAdmin({
      env: testEnv,
      UserModel,
      connectDb: async () => {},
      disconnectDb: async () => {
        disconnected = true;
      },
      inputs: {
        name: 'Primary Admin',
        email: 'Admin@Example.COM',
        password: 'AdminPassword123!',
      },
      logger: noopLogger,
    });

    assert.equal(disconnected, true);
    assert.equal(first.created, true);
    assert.equal(first.user.role, 'admin');
    assert.equal(first.user.email, 'admin@example.com');
    assert.equal('password' in first.user, false);

    const stored = UserModel.users[0];
    assert.notEqual(stored.password, 'AdminPassword123!');
    assert.equal(await verifyPassword('AdminPassword123!', stored.password), true);

    const rerun = await runSeedAdmin({
      env: testEnv,
      UserModel,
      connectDb: async () => {},
      disconnectDb: async () => {},
      inputs: {
        name: 'Primary Admin',
        email: 'admin@example.com',
        password: 'AdminPassword123!',
      },
      logger: noopLogger,
    });

    assert.equal(rerun.created, false);
    assert.equal(UserModel.users.length, 1);
  });

  it('does not promote an existing developer account and rejects invalid credentials', async () => {
    const UserModel = createSeedTestUserModel();
    await UserModel.create({
      name: 'Existing Dev',
      email: 'dev@example.com',
      password: 'hashed_password',
      role: 'developer',
    });

    await assert.rejects(
      () =>
        runSeedAdmin({
          env: testEnv,
          UserModel,
          connectDb: async () => {},
          disconnectDb: async () => {},
          inputs: {
            name: 'Existing Dev',
            email: 'dev@example.com',
            password: 'AdminPassword123!',
          },
          logger: noopLogger,
        }),
      /will not be promoted/,
    );

    const existing = UserModel.users[0];
    assert.equal(existing.role, 'developer');

    await assert.rejects(
      () =>
        runSeedAdmin({
          env: testEnv,
          UserModel,
          connectDb: async () => {},
          disconnectDb: async () => {},
          inputs: {
            name: 'Bad Admin',
            email: 'not-an-email',
            password: 'short',
          },
          logger: noopLogger,
        }),
      /Invalid administrator details/,
    );
  });
});
