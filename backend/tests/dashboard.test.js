import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import { signAccessToken } from '../src/utils/jwt.js';

function createDashboardTestStores() {
  const admin = {
    _id: new mongoose.Types.ObjectId('6b0000000000000000000001'),
    name: 'Admin Dash',
    email: 'admin.dash@example.com',
    password: '$2a$12$neverExposedAdmin',
    role: 'admin',
  };
  const devA = {
    _id: new mongoose.Types.ObjectId('6b0000000000000000000002'),
    name: 'Dev Dash A',
    email: 'deva.dash@example.com',
    password: '$2a$12$neverExposedDevA',
    role: 'developer',
  };
  const devB = {
    _id: new mongoose.Types.ObjectId('6b0000000000000000000003'),
    name: 'Dev Dash B',
    email: 'devb.dash@example.com',
    password: '$2a$12$neverExposedDevB',
    role: 'developer',
  };
  const users = [admin, devA, devB];
  let issues = [];
  let activities = [];

  const evalCondExpr = (doc, expr) => {
    if ('$eq' in expr) {
      const [fieldRef, val] = expr.$eq;
      const actual = doc[fieldRef.slice(1)] ?? null;
      if (val === null) return actual === null;
      return String(actual) === String(val);
    }
    if ('$in' in expr) {
      const [fieldRef, list] = expr.$in;
      return list.includes(doc[fieldRef.slice(1)]);
    }
    if ('$and' in expr) {
      return expr.$and.every((sub) => evalCondExpr(doc, sub));
    }
    return false;
  };

  const makeQuery = (resolved) => {
    const p = Promise.resolve(resolved);
    p.select = () => p;
    return p;
  };

  const UserModel = {
    findById(id) {
      const u = users.find((x) => String(x._id) === String(id)) ?? null;
      return makeQuery(u ? { _id: u._id, name: u.name, email: u.email, role: u.role } : null);
    },
    find(filter) {
      const ids = filter?._id?.$in ?? [];
      const rows = users.filter((u) => ids.some((id) => String(id) === String(u._id)));
      return makeQuery(rows.map((u) => ({ _id: u._id, name: u.name, role: u.role })));
    },
  };

  const IssueModel = {
    collection: { name: 'issues' },
    seed(doc) {
      issues.push({ ...doc });
    },
    async aggregate(pipeline) {
      if (pipeline[0]?.$group) {
        if (issues.length === 0) return [];
        const groupSpec = pipeline[0].$group;
        const out = { _id: null };
        for (const [k, op] of Object.entries(groupSpec)) {
          if (k === '_id') continue;
          if (op.$sum === 1) {
            out[k] = issues.length;
          } else if (op.$sum?.$cond) {
            const [condExpr, tVal, fVal] = op.$sum.$cond;
            out[k] = issues.reduce((acc, doc) => acc + (evalCondExpr(doc, condExpr) ? tVal : fVal), 0);
          }
        }
        return [out];
      }
      return [];
    },
  };

  const ActivityLogModel = {
    seed(doc) {
      activities.push({ ...doc });
    },
    async aggregate(pipeline) {
      let rows = [...activities];
      for (const stage of pipeline) {
        if ('$sort' in stage) {
          rows = [...rows].sort((a, b) => {
            const diff = b.createdAt.getTime() - a.createdAt.getTime();
            return diff !== 0 ? diff : String(b._id).localeCompare(String(a._id));
          });
        } else if ('$lookup' in stage && stage.$lookup.localField === 'issue') {
          rows = rows.map((r) => {
            const found = issues.find((i) => String(i._id) === String(r.issue));
            return { ...r, issueDoc: found ? [{ _id: found._id, title: found.title }] : [] };
          });
        } else if ('$addFields' in stage && 'issueDeleted' in stage.$addFields) {
          rows = rows.map((r) => ({
            ...r,
            issueDeleted: r.issueDoc.length === 0,
            issueTitle: r.issueDoc[0]?.title ?? null,
          }));
        } else if ('$match' in stage) {
          const m = stage.$match;
          if ('$or' in m) {
            rows = rows.filter((r) => !r.issueDeleted || r.action === 'issue_deleted');
          } else if ('issueDeleted' in m) {
            rows = rows.filter((r) => r.issueDeleted === m.issueDeleted);
          }
        } else if ('$limit' in stage) {
          rows = rows.slice(0, stage.$limit);
        } else if ('$lookup' in stage && stage.$lookup.localField === 'actor') {
          rows = rows.map((r) => {
            const actor = users.find((u) => String(u._id) === String(r.actor));
            return { ...r, actorDoc: actor ? [{ _id: actor._id, name: actor.name, role: actor.role }] : [] };
          });
        } else if ('$addFields' in stage && 'actor' in stage.$addFields) {
          rows = rows.map((r) => ({ ...r, actor: r.actorDoc[0] ?? null }));
        }
      }
      return rows;
    },
  };

  return {
    admin,
    devA,
    devB,
    UserModel,
    IssueModel,
    ActivityLogModel,
    reset() {
      issues = [];
      activities = [];
    },
  };
}

describe('Dashboard Statistics and Recent Activity Feed APIs', () => {
  const testEnv = validateEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase5_123456!',
  });

  const stores = createDashboardTestStores();
  const tokens = {
    admin: signAccessToken({ userId: stores.admin._id, secret: testEnv.JWT_SECRET }),
    devA: signAccessToken({ userId: stores.devA._id, secret: testEnv.JWT_SECRET }),
  };

  let server;
  let baseUrl;

  before(async () => {
    const app = createApp({
      env: testEnv,
      UserModel: stores.UserModel,
      IssueModel: stores.IssueModel,
      ActivityLogModel: stores.ActivityLogModel,
      getDatabaseStatus: () => ({ isConnected: true, state: 'connected' }),
      rateLimitOptions: { limit: 1000, windowMs: 60_000 },
    });
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeIdleConnections?.();
    });
  });

  beforeEach(() => {
    stores.reset();
  });

  it('computes overview, priority distribution, resolution rate, and personal workload accurately (and zero state)', async () => {
    // Empty collection -> zeros everywhere
    const zeroRes = await fetch(`${baseUrl}/api/dashboard/stats`, {
      headers: { Authorization: `Bearer ${tokens.devA}` },
    });
    const zeroBody = await zeroRes.json();
    assert.equal(zeroRes.status, 200);
    assert.deepEqual(zeroBody.data, {
      overview: {
        totalIssues: 0,
        openIssues: 0,
        inProgressIssues: 0,
        resolvedIssues: 0,
        unassignedIssues: 0,
        resolutionRate: 0,
      },
      priorityDistribution: { low: 0, medium: 0, high: 0, critical: 0 },
      personal: {
        reportedByMe: 0,
        assignedToMe: 0,
        activeAssignedToMe: 0,
        resolvedAssignedToMe: 0,
      },
    });

    // Seed 3 issues -> 1 resolved => 33.3%
    stores.IssueModel.seed({
      _id: new mongoose.Types.ObjectId(),
      status: 'open',
      priority: 'high',
      reporter: stores.devA._id,
      assignee: null,
    });
    stores.IssueModel.seed({
      _id: new mongoose.Types.ObjectId(),
      status: 'in_progress',
      priority: 'critical',
      reporter: stores.devB._id,
      assignee: stores.devA._id,
    });
    stores.IssueModel.seed({
      _id: new mongoose.Types.ObjectId(),
      status: 'resolved',
      priority: 'low',
      reporter: stores.devA._id,
      assignee: stores.devA._id,
    });

    const statsRes = await fetch(`${baseUrl}/api/dashboard/stats`, {
      headers: { Authorization: `Bearer ${tokens.devA}` },
    });
    const statsBody = await statsRes.json();
    assert.equal(statsRes.status, 200);
    assert.deepEqual(statsBody.data, {
      overview: {
        totalIssues: 3,
        openIssues: 1,
        inProgressIssues: 1,
        resolvedIssues: 1,
        unassignedIssues: 1,
        resolutionRate: 33.3,
      },
      priorityDistribution: { low: 1, medium: 0, high: 1, critical: 1 },
      personal: {
        reportedByMe: 2,
        assignedToMe: 2,
        activeAssignedToMe: 1,
        resolvedAssignedToMe: 1,
      },
    });

    // Reject unauthenticated & personal userId spoofing attempts
    assert.equal((await fetch(`${baseUrl}/api/dashboard/stats`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/dashboard/stats?userId=${stores.admin._id}`, {
          headers: { Authorization: `Bearer ${tokens.devA}` },
        })
      ).status,
      400,
    );
  });

  it('filters deleted-issue visibility before limit and handles limits and missing actors safely', async () => {
    const existingId = new mongoose.Types.ObjectId('6c0000000000000000000010');
    const deletedId = new mongoose.Types.ObjectId('6c0000000000000000000099');
    const missingActorId = new mongoose.Types.ObjectId('6c0000000000000000000999');

    stores.IssueModel.seed({ _id: existingId, issueId: 'FF-D0000001', title: 'Existing live issue' });

    const base = new Date('2026-12-16T01:00:00.000Z').getTime();
    stores.ActivityLogModel.seed({
      _id: new mongoose.Types.ObjectId(),
      issue: existingId,
      issueId: 'FF-D0000001',
      actor: missingActorId, // Missing deleted user should not crash feed
      action: 'issue_created',
      changes: [{ field: 'status', previousValue: null, newValue: 'open' }],
      createdAt: new Date(base + 1000),
    });
    stores.ActivityLogModel.seed({
      _id: new mongoose.Types.ObjectId(),
      issue: deletedId,
      issueId: 'FF-D0000099',
      actor: stores.devA._id,
      action: 'issue_updated',
      changes: [{ field: 'description', previousValue: 'Sensitive deleted text', newValue: 'Updated secret' }],
      createdAt: new Date(base + 2000),
    });
    stores.ActivityLogModel.seed({
      _id: new mongoose.Types.ObjectId(),
      issue: deletedId,
      issueId: 'FF-D0000099',
      actor: stores.admin._id,
      action: 'issue_deleted',
      changes: [],
      createdAt: new Date(base + 3000),
    });

    // Developer limit=1 should skip BOTH deleted-issue entries BEFORE applying limit=1
    const devFeedRes = await fetch(`${baseUrl}/api/dashboard/activity?limit=1`, {
      headers: { Authorization: `Bearer ${tokens.devA}` },
    });
    const devFeedBody = await devFeedRes.json();
    assert.equal(devFeedRes.status, 200);
    assert.equal(devFeedBody.data.activities.length, 1);
    assert.equal(devFeedBody.data.activities[0].issueId, 'FF-D0000001');
    assert.equal(devFeedBody.data.activities[0].actor, null);
    assert.equal(devFeedBody.data.activities[0].issueDeleted, false);

    // Admin sees minimal issue_deleted event plus existing issue event, NEVER deleted issue_updated description
    const adminFeedRes = await fetch(`${baseUrl}/api/dashboard/activity?limit=10`, {
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    const adminFeedBody = await adminFeedRes.json();
    assert.equal(adminFeedRes.status, 200);
    assert.equal(adminFeedBody.data.activities.length, 2);
    assert.equal(adminFeedBody.data.activities[0].action, 'issue_deleted');
    assert.equal(adminFeedBody.data.activities[0].issueDeleted, true);
    assert.equal(adminFeedBody.data.activities[0].issueTitle, null);
    assert.deepEqual(adminFeedBody.data.activities[0].changes, []);
    assert.equal(JSON.stringify(adminFeedBody).includes('Sensitive deleted text'), false);
    assert.equal('password' in adminFeedBody.data.activities[0].actor, false);

    // Invalid limits rejected with 400
    for (const bad of ['limit=0', 'limit=51', 'limit=-2', 'limit=1.5', 'extra=1']) {
      assert.equal(
        (
          await fetch(`${baseUrl}/api/dashboard/activity?${bad}`, {
            headers: { Authorization: `Bearer ${tokens.admin}` },
          })
        ).status,
        400,
      );
    }
  });
});
