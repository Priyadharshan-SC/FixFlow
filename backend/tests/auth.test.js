import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import { JWT_ISSUER, JWT_AUDIENCE, signAccessToken } from '../src/utils/jwt.js';

function createInMemoryUserModel() {
  const users = [];
  let forceNextCreateDuplicate = false;

  const projectUser = (doc, selectSpec) => {
    if (!doc) return null;
    const copy = { ...doc };
    if (selectSpec !== '+password') {
      delete copy.password;
    }
    return copy;
  };

  return {
    reset() {
      users.length = 0;
      forceNextCreateDuplicate = false;
    },
    seed(user) {
      users.push({ ...user });
    },
    updateRoleById(id, role) {
      const target = users.find((u) => String(u._id) === String(id));
      if (target) target.role = role;
    },
    deleteById(id) {
      const idx = users.findIndex((u) => String(u._id) === String(id));
      if (idx !== -1) users.splice(idx, 1);
    },
    simulateNextCreateDuplicateError() {
      forceNextCreateDuplicate = true;
    },
    findOne(query) {
      const match = users.find((u) => u.email === query.email) ?? null;
      const resultWithoutPassword = projectUser(match);
      const chain = Promise.resolve(resultWithoutPassword);
      chain.select = (spec) => Promise.resolve(projectUser(match, spec));
      return chain;
    },
    findById(id) {
      const match = users.find((u) => String(u._id) === String(id)) ?? null;
      const resultWithoutPassword = projectUser(match);
      const chain = Promise.resolve(resultWithoutPassword);
      chain.select = (spec) => Promise.resolve(projectUser(match, spec));
      return chain;
    },
    async create(data) {
      if (forceNextCreateDuplicate) {
        forceNextCreateDuplicate = false;
        const dupErr = new Error('E11000 duplicate key error');
        dupErr.code = 11000;
        throw dupErr;
      }
      if (users.some((u) => u.email === data.email)) {
        const dupErr = new Error('E11000 duplicate key error');
        dupErr.code = 11000;
        throw dupErr;
      }
      const created = {
        _id: new mongoose.Types.ObjectId(),
        name: data.name,
        email: data.email,
        password: data.password,
        role: data.role ?? 'developer',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      users.push(created);
      return { ...created };
    },
  };
}

async function startTestServer(app) {
  const server = await new Promise((resolve) => {
    const httpServer = app.listen(0, '127.0.0.1', () => resolve(httpServer));
  });
  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

async function stopTestServer(server) {
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe('Authentication APIs & JWT middleware (mocked DB repository)', () => {
  const testEnv = validateEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase3_123456!',
    JWT_EXPIRES_IN: '1h',
  });

  const mockUserModel = createInMemoryUserModel();
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp({
      env: testEnv,
      UserModel: mockUserModel,
      getDatabaseStatus: () => ({ isConnected: true, state: 'connected' }),
      registerRateLimitOptions: { limit: 50, windowMs: 60_000 },
      loginRateLimitOptions: { limit: 50, windowMs: 60_000 },
    });
    ({ server, baseUrl } = await startTestServer(app));
  });

  after(async () => {
    await stopTestServer(server);
  });

  beforeEach(() => {
    mockUserModel.reset();
  });

  describe('POST /api/auth/register', () => {
    it('registers a developer, hashes password, and returns sanitized user + HS256 JWT', async () => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '  Demo Developer  ',
          email: '  Developer@Example.COM ',
          password: 'ExamplePassword123!',
        }),
      });
      const body = await res.json();

      assert.equal(res.status, 201);
      assert.equal(body.success, true);
      assert.equal(body.message, 'Registration successful');
      assert.equal(body.data.user.name, 'Demo Developer');
      assert.equal(body.data.user.email, 'developer@example.com');
      assert.equal(body.data.user.role, 'developer');
      assert.equal('password' in body.data.user, false);
      assert.equal(typeof body.data.token, 'string');

      const decoded = jwt.verify(body.data.token, testEnv.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      assert.equal(decoded.sub, body.data.user.id);
    });

    it('rejects invalid email, missing name, missing/short/too-long passwords with HTTP 400', async () => {
      const cases = [
        { name: 'Valid User', email: 'not-an-email', password: 'ExamplePassword123!' },
        { email: 'dev@example.com', password: 'ExamplePassword123!' },
        { name: 'Valid User', email: 'dev@example.com' },
        { name: 'Valid User', email: 'dev@example.com', password: 'short' },
        { name: 'Valid User', email: 'dev@example.com', password: 'A'.repeat(73) },
      ];

      for (const payload of cases) {
        const res = await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const body = await res.json();
        assert.equal(res.status, 400);
        assert.equal(body.success, false);
        assert.equal(body.message, 'Validation failed');
      }
    });

    it('rejects attempted admin role assignment and unexpected fields with HTTP 400', async () => {
      for (const payload of [
        {
          name: 'Evil Admin',
          email: 'evil@example.com',
          password: 'ExamplePassword123!',
          role: 'admin',
        },
        {
          name: 'Mass Assign',
          email: 'mass@example.com',
          password: 'ExamplePassword123!',
          passwordHash: 'anything',
        },
      ]) {
        const res = await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const body = await res.json();
        assert.equal(res.status, 400);
        assert.equal(body.success, false);
      }
    });

    it('rejects duplicate email and concurrent E11000 duplicate-key races with HTTP 409', async () => {
      await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'First User',
          email: 'dup@example.com',
          password: 'ExamplePassword123!',
        }),
      });

      const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Second User',
          email: 'DUP@example.com',
          password: 'ExamplePassword123!',
        }),
      });
      assert.equal(dupRes.status, 409);

      mockUserModel.simulateNextCreateDuplicateError();
      const raceRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Race User',
          email: 'race@example.com',
          password: 'ExamplePassword123!',
        }),
      });
      const raceBody = await raceRes.json();
      assert.equal(raceRes.status, 409);
      assert.equal(raceBody.success, false);
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in with valid credentials and returns generic 401 for wrong password or unknown email', async () => {
      await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Login User',
          email: 'login@example.com',
          password: 'ExamplePassword123!',
        }),
      });

      const okRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'LOGIN@example.com',
          password: 'ExamplePassword123!',
        }),
      });
      const okBody = await okRes.json();
      assert.equal(okRes.status, 200);
      assert.equal(okBody.success, true);
      assert.equal(okBody.data.user.email, 'login@example.com');
      assert.equal('password' in okBody.data.user, false);
      assert.equal(typeof okBody.data.token, 'string');

      const wrongPwRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'login@example.com',
          password: 'WrongPassword123!',
        }),
      });
      const wrongPwBody = await wrongPwRes.json();

      const unknownEmailRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'nobody@example.com',
          password: 'ExamplePassword123!',
        }),
      });
      const unknownEmailBody = await unknownEmailRes.json();

      assert.equal(wrongPwRes.status, 401);
      assert.equal(unknownEmailRes.status, 401);
      assert.deepEqual(wrongPwBody, unknownEmailBody);
      assert.equal(wrongPwBody.message, 'Invalid email or password');

      const badBodyRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bad-email', password: '' }),
      });
      assert.equal(badBodyRes.status, 400);
    });
  });

  describe('GET /api/auth/me and JWT validation', () => {
    it('retrieves profile with valid token and rejects missing/malformed/bad/expired/deleted tokens', async () => {
      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Profile User',
          email: 'me@example.com',
          password: 'ExamplePassword123!',
        }),
      });
      const regBody = await regRes.json();
      const validToken = regBody.data.token;
      const userId = regBody.data.user.id;

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${validToken}` },
      });
      const meBody = await meRes.json();
      assert.equal(meRes.status, 200);
      assert.equal(meBody.success, true);
      assert.equal(meBody.message, 'User profile retrieved');
      assert.deepEqual(meBody.data.user, regBody.data.user);
      assert.equal('password' in meBody.data.user, false);

      // Missing and malformed headers
      for (const headers of [
        {},
        { Authorization: validToken },
        { Authorization: 'Basic abc' },
        { Authorization: 'Bearer ' },
      ]) {
        const res = await fetch(`${baseUrl}/api/auth/me`, { headers });
        assert.equal(res.status, 401);
      }

      // Wrong signature
      const wrongSig = signAccessToken({
        userId,
        secret: 'DifferentSecretKeyForFixFlowPhase3_123456!',
      });
      assert.equal(
        (await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${wrongSig}` } }))
          .status,
        401,
      );

      // Expired token
      const expired = jwt.sign({}, testEnv.JWT_SECRET, {
        algorithm: 'HS256',
        subject: userId,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expiresIn: -5,
      });
      assert.equal(
        (await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${expired}` } }))
          .status,
        401,
      );

      // Wrong issuer / audience
      const wrongIssuer = jwt.sign({}, testEnv.JWT_SECRET, {
        algorithm: 'HS256',
        subject: userId,
        issuer: 'wrong-issuer',
        audience: JWT_AUDIENCE,
        expiresIn: '1h',
      });
      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${wrongIssuer}` },
          })
        ).status,
        401,
      );

      // Invalid subject
      const badSubject = signAccessToken({
        userId: 'not-a-valid-object-id',
        secret: testEnv.JWT_SECRET,
      });
      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${badSubject}` },
          })
        ).status,
        401,
      );

      // Deleted user in DB
      mockUserModel.deleteById(userId);
      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${validToken}` },
          })
        ).status,
        401,
      );
    });

    it('forwards unexpected database errors to centralized 500 error handler instead of returning 401', async () => {
      const failingUserModel = {
        findById() {
          return {
            select() {
              return Promise.reject(new Error('DB connection dropped'));
            },
          };
        },
      };

      const failApp = createApp({
        env: testEnv,
        UserModel: failingUserModel,
        getDatabaseStatus: () => ({ isConnected: true, state: 'connected' }),
      });
      const failSrv = await startTestServer(failApp);
      try {
        const token = signAccessToken({
          userId: new mongoose.Types.ObjectId().toString(),
          secret: testEnv.JWT_SECRET,
        });
        const res = await fetch(`${failSrv.baseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const body = await res.json();
        assert.equal(res.status, 500);
        assert.equal(body.success, false);
      } finally {
        await stopTestServer(failSrv.server);
      }
    });
  });

  describe('Authentication rate limiting', () => {
    it('enforces login and registration limits with 429 JSON responses and headers', async () => {
      const rlApp = createApp({
        env: testEnv,
        UserModel: mockUserModel,
        getDatabaseStatus: () => ({ isConnected: true, state: 'connected' }),
        registerRateLimitOptions: { limit: 2, windowMs: 60_000 },
        loginRateLimitOptions: { limit: 2, windowMs: 60_000 },
      });
      const rlSrv = await startTestServer(rlApp);

      try {
        for (let i = 0; i < 2; i += 1) {
          const r = await fetch(`${rlSrv.baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'x@example.com', password: 'ExamplePassword123!' }),
          });
          assert.equal(r.status, 401);
          assert.ok(r.headers.get('ratelimit'));
        }

        const blockedLogin = await fetch(`${rlSrv.baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'x@example.com', password: 'ExamplePassword123!' }),
        });
        const blockedLoginBody = await blockedLogin.json();
        assert.equal(blockedLogin.status, 429);
        assert.equal(blockedLoginBody.success, false);

        for (let i = 0; i < 2; i += 1) {
          await fetch(`${rlSrv.baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: `User ${i}`,
              email: `u${i}@example.com`,
              password: 'ExamplePassword123!',
            }),
          });
        }

        const blockedReg = await fetch(`${rlSrv.baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'User 3',
            email: 'u3@example.com',
            password: 'ExamplePassword123!',
          }),
        });
        assert.equal(blockedReg.status, 429);
      } finally {
        await stopTestServer(rlSrv.server);
      }
    });
  });
});
