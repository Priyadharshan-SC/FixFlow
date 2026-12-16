import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import { signAccessToken } from '../src/utils/jwt.js';

function createAuthzTestStores() {
  const admin = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Admin User',
    email: 'admin@example.com',
    role: 'admin',
  };
  const reporterDev = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Reporter Dev',
    email: 'reporter@example.com',
    role: 'developer',
  };
  const assignedDev = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Assigned Dev',
    email: 'assigned@example.com',
    role: 'developer',
  };
  const unrelatedDev = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Unrelated Dev',
    email: 'unrelated@example.com',
    role: 'developer',
  };
  const users = [admin, reporterDev, assignedDev, unrelatedDev];
  let issues = [];

  const makeQuery = (resolvedValue) => {
    const p = Promise.resolve(resolvedValue);
    p.select = () => p;
    p.populate = () => p;
    p.sort = () => p;
    p.skip = () => p;
    p.limit = () => p;
    p.session = () => p;
    return p;
  };

  const populate = (doc) => {
    if (!doc) return null;
    const copy = { ...doc };
    const rep = users.find((u) => String(u._id) === String(copy.reporter));
    const asg = copy.assignee ? users.find((u) => String(u._id) === String(copy.assignee)) : null;
    copy.reporter = rep ? { _id: rep._id, name: rep.name, role: rep.role } : copy.reporter;
    copy.assignee = asg ? { _id: asg._id, name: asg.name, role: asg.role } : null;
    copy.populate = async () => copy;
    return copy;
  };

  const UserModel = {
    findById(id) {
      const match = users.find((u) => String(u._id) === String(id)) ?? null;
      return makeQuery(match ? { ...match } : null);
    },
    find(filter) {
      const matched = users.filter((u) => !filter.role || u.role === filter.role);
      return makeQuery(matched.map((u) => ({ ...u })));
    },
    countDocuments(filter) {
      return Promise.resolve(users.filter((u) => !filter.role || u.role === filter.role).length);
    },
  };

  const CommentModel = {
    async deleteMany() {
      return { deletedCount: 0 };
    },
  };

  const ActivityLogModel = {
    async create(docs) {
      const list = Array.isArray(docs) ? docs : [docs];
      const saved = list.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d, createdAt: new Date() }));
      return Array.isArray(docs) ? saved : saved[0];
    },
  };

  const IssueModel = {
    seed(doc) {
      issues.push({ ...doc });
    },
    reset() {
      issues = [];
    },
    async create(dataOrList) {
      const list = Array.isArray(dataOrList) ? dataOrList : [dataOrList];
      const created = list.map((data) => {
        const doc = { _id: new mongoose.Types.ObjectId(), ...data, createdAt: new Date(), updatedAt: new Date() };
        issues.push(doc);
        return populate(doc);
      });
      return Array.isArray(dataOrList) ? created : created[0];
    },
    findById(id) {
      const match = issues.find((i) => String(i._id) === String(id)) ?? null;
      return makeQuery(populate(match));
    },
    findOneAndUpdate(cond, update) {
      const idx = issues.findIndex((doc) => {
        for (const [k, v] of Object.entries(cond)) {
          if (v && typeof v === 'object' && '$ne' in v) {
            if (doc[k] == v.$ne) return false;
          } else if (v && typeof v === 'object' && '$in' in v) {
            if (!v.$in.includes(doc[k])) return false;
          } else if (String(doc[k]) !== String(v)) {
            return false;
          }
        }
        return true;
      });
      if (idx === -1) return makeQuery(null);
      issues[idx] = { ...issues[idx], ...(update.$set ?? {}), updatedAt: new Date() };
      return makeQuery(populate(issues[idx]));
    },
    findOneAndDelete(cond) {
      const idx = issues.findIndex((i) => String(i._id) === String(cond._id));
      if (idx === -1) return Promise.resolve(null);
      const [removed] = issues.splice(idx, 1);
      return Promise.resolve(removed);
    },
  };

  return {
    admin,
    reporterDev,
    assignedDev,
    unrelatedDev,
    UserModel,
    IssueModel,
    CommentModel,
    ActivityLogModel,
  };
}

describe('Role and resource-level issue authorization matrix', () => {
  const testEnv = validateEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase4_123456!',
  });

  const stores = createAuthzTestStores();
  const tokens = {
    admin: signAccessToken({ userId: stores.admin._id, secret: testEnv.JWT_SECRET }),
    reporter: signAccessToken({ userId: stores.reporterDev._id, secret: testEnv.JWT_SECRET }),
    assigned: signAccessToken({ userId: stores.assignedDev._id, secret: testEnv.JWT_SECRET }),
    unrelated: signAccessToken({ userId: stores.unrelatedDev._id, secret: testEnv.JWT_SECRET }),
  };

  let server;
  let baseUrl;
  let openIssueId;
  let inProgressIssueId;
  let resolvedIssueId;

  before(async () => {
    const app = createApp({
      env: testEnv,
      UserModel: stores.UserModel,
      IssueModel: stores.IssueModel,
      CommentModel: stores.CommentModel,
      ActivityLogModel: stores.ActivityLogModel,
      runTransactionFn: async (fn) => fn({ id: 'mock-session' }),
      getDatabaseStatus: () => ({ isConnected: true, state: 'connected' }),
      rateLimitOptions: { limit: 500, windowMs: 60_000 },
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
    stores.IssueModel.reset();
    openIssueId = new mongoose.Types.ObjectId();
    inProgressIssueId = new mongoose.Types.ObjectId();
    resolvedIssueId = new mongoose.Types.ObjectId();

    stores.IssueModel.seed({
      _id: openIssueId,
      issueId: 'FF-00000001',
      title: 'Open reporter issue',
      description: 'Open issue reported by reporterDev and assigned to assignedDev.',
      status: 'open',
      priority: 'medium',
      reporter: stores.reporterDev._id,
      assignee: stores.assignedDev._id,
      resolvedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    stores.IssueModel.seed({
      _id: inProgressIssueId,
      issueId: 'FF-00000002',
      title: 'In progress issue',
      description: 'In-progress issue reported by reporterDev.',
      status: 'in_progress',
      priority: 'high',
      reporter: stores.reporterDev._id,
      assignee: stores.assignedDev._id,
      resolvedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    stores.IssueModel.seed({
      _id: resolvedIssueId,
      issueId: 'FF-00000003',
      title: 'Resolved issue item',
      description: 'Resolved issue that only admin can reopen.',
      status: 'resolved',
      priority: 'low',
      reporter: stores.reporterDev._id,
      assignee: stores.assignedDev._id,
      resolvedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  it('requires authentication for all issue and developer directory endpoints', async () => {
    for (const [method, path] of [
      ['POST', '/api/issues'],
      ['GET', '/api/issues'],
      ['GET', `/api/issues/${openIssueId}`],
      ['PATCH', `/api/issues/${openIssueId}`],
      ['PATCH', `/api/issues/${openIssueId}/assign`],
      ['PATCH', `/api/issues/${openIssueId}/status`],
      ['DELETE', `/api/issues/${openIssueId}`],
      ['GET', '/api/users/developers'],
    ]) {
      const res = await fetch(`${baseUrl}${path}`, { method });
      assert.equal(res.status, 401);
    }
  });

  it('enforces edit permissions across admin, reporter dev, and other devs', async () => {
    // Reporter dev can edit title/description of own open issue
    const ownEdit = await fetch(`${baseUrl}/api/issues/${openIssueId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.reporter}`,
      },
      body: JSON.stringify({ title: 'Updated own open title' }),
    });
    assert.equal(ownEdit.status, 200);

    // Reporter dev cannot change priority after creation
    const priorityEdit = await fetch(`${baseUrl}/api/issues/${openIssueId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.reporter}`,
      },
      body: JSON.stringify({ priority: 'critical' }),
    });
    assert.equal(priorityEdit.status, 403);

    // Reporter dev cannot edit own non-open issue
    const nonOpenEdit = await fetch(`${baseUrl}/api/issues/${inProgressIssueId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.reporter}`,
      },
      body: JSON.stringify({ title: 'Cannot edit in_progress' }),
    });
    assert.equal(nonOpenEdit.status, 403);

    // Unrelated dev cannot edit another user's open issue
    const otherEdit = await fetch(`${baseUrl}/api/issues/${openIssueId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.unrelated}`,
      },
      body: JSON.stringify({ title: 'Hijack attempt' }),
    });
    assert.equal(otherEdit.status, 403);

    // Admin can edit title, description, and priority of any issue
    const adminEdit = await fetch(`${baseUrl}/api/issues/${inProgressIssueId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.admin}`,
      },
      body: JSON.stringify({ title: 'Admin updated title', priority: 'critical' }),
    });
    assert.equal(adminEdit.status, 200);
    const adminEditBody = await adminEdit.json();
    assert.equal(adminEditBody.data.issue.priority, 'critical');
  });

  it('restricts assignment, deletion, reopening, and developer directory appropriately', async () => {
    // Developers cannot assign, delete, list developer directory, or reopen resolved issues
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${openIssueId}/assign`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.reporter}` },
          body: JSON.stringify({ assigneeId: String(stores.unrelatedDev._id) }),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${openIssueId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${tokens.reporter}` },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/users/developers`, {
          headers: { Authorization: `Bearer ${tokens.reporter}` },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${resolvedIssueId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.assigned}` },
          body: JSON.stringify({ status: 'open' }),
        })
      ).status,
      403,
    );

    // Assigned developer CAN transition open -> in_progress; unrelated dev CANNOT
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${openIssueId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.unrelated}` },
          body: JSON.stringify({ status: 'in_progress' }),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${openIssueId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.assigned}` },
          body: JSON.stringify({ status: 'in_progress' }),
        })
      ).status,
      200,
    );

    // Admin can reopen, list developers, assign, and delete
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${resolvedIssueId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
          body: JSON.stringify({ status: 'open' }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/users/developers`, {
          headers: { Authorization: `Bearer ${tokens.admin}` },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${openIssueId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${tokens.admin}` },
        })
      ).status,
      200,
    );
  });
});
