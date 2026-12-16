import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import { ACTIVITY_ACTION_VALUES, ACTIVITY_ACTIONS } from '../src/constants/activity.constants.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { createActivityService } from '../src/services/activity.service.js';
import { signAccessToken } from '../src/utils/jwt.js';

function createActivityTestStores() {
  const admin = {
    _id: new mongoose.Types.ObjectId('6a0000000000000000000001'),
    name: 'Admin Ada',
    email: 'ada.admin@example.com',
    password: '$2a$12$neverExposedAdmin',
    role: 'admin',
  };
  const dev1 = {
    _id: new mongoose.Types.ObjectId('6a0000000000000000000002'),
    name: 'Dev One',
    email: 'dev1@example.com',
    password: '$2a$12$neverExposedDev1',
    role: 'developer',
  };
  const dev2 = {
    _id: new mongoose.Types.ObjectId('6a0000000000000000000003'),
    name: 'Dev Two',
    email: 'dev2@example.com',
    password: '$2a$12$neverExposedDev2',
    role: 'developer',
  };
  const users = [admin, dev1, dev2];
  let issues = [];
  let comments = [];
  let activities = [];

  const makeQuery = (resolvedValue) => {
    const p = Promise.resolve(resolvedValue);
    p.select = () => p;
    p.populate = () => p;
    p.session = () => p;
    return p;
  };

  const populateIssue = (doc) => {
    if (!doc) return null;
    const copy = { ...doc };
    const rep = users.find((u) => String(u._id) === String(copy.reporter));
    const asg = copy.assignee ? users.find((u) => String(u._id) === String(copy.assignee)) : null;
    copy.reporter = rep ? { _id: rep._id, name: rep.name, role: rep.role } : copy.reporter;
    copy.assignee = asg ? { _id: asg._id, name: asg.name, role: asg.role } : null;
    copy.populate = async () => copy;
    return copy;
  };

  const populateActivity = (act) => {
    if (!act) return null;
    const actor = users.find((u) => String(u._id) === String(act.actor));
    return {
      ...act,
      actor: actor ? { _id: actor._id, name: actor.name, role: actor.role } : act.actor,
    };
  };

  const matchesCond = (doc, cond) => {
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
    async create(docs) {
      const list = Array.isArray(docs) ? docs : [docs];
      const saved = list.map((d) => {
        const doc = {
          _id: d._id ?? new mongoose.Types.ObjectId(),
          commentRevision: 0,
          ...d,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        issues.push(doc);
        return populateIssue(doc);
      });
      return Array.isArray(docs) ? saved : saved[0];
    },
    findById(id) {
      const match = issues.find((i) => String(i._id) === String(id)) ?? null;
      return makeQuery(populateIssue(match));
    },
    findOneAndUpdate(cond, update) {
      const idx = issues.findIndex((i) => matchesCond(i, cond));
      if (idx === -1) return makeQuery(null);
      const revInc = update?.$inc?.commentRevision ?? 0;
      issues[idx] = {
        ...issues[idx],
        ...(update.$set ?? {}),
        commentRevision: (issues[idx].commentRevision ?? 0) + revInc,
        updatedAt: update.$inc && !update.$set ? issues[idx].updatedAt : new Date(),
      };
      return makeQuery(populateIssue(issues[idx]));
    },
    findOneAndDelete(cond) {
      const idx = issues.findIndex((i) => String(i._id) === String(cond._id));
      if (idx === -1) return Promise.resolve(null);
      const [removed] = issues.splice(idx, 1);
      return Promise.resolve(removed);
    },
  };

  const CommentModel = {
    async create(docs) {
      const list = Array.isArray(docs) ? docs : [docs];
      const saved = list.map((d) => {
        const doc = { _id: new mongoose.Types.ObjectId(), ...d, createdAt: new Date(), updatedAt: new Date() };
        comments.push(doc);
        return doc;
      });
      return Array.isArray(docs) ? saved : saved[0];
    },
    findById(id) {
      const c = comments.find((x) => String(x._id) === String(id)) ?? null;
      return makeQuery(c);
    },
    deleteMany(filter) {
      const before = comments.length;
      comments = comments.filter((c) => String(c.issue) !== String(filter.issue));
      return Promise.resolve({ deletedCount: before - comments.length });
    },
  };

  const ActivityLogModel = {
    async create(docs) {
      const list = Array.isArray(docs) ? docs : [docs];
      const now = Date.now();
      const saved = list.map((d) => {
        const doc = {
          _id: new mongoose.Types.ObjectId(),
          ...d,
          createdAt: new Date(now + activities.length),
        };
        activities.push(doc);
        return doc;
      });
      return Array.isArray(docs) ? saved : saved[0];
    },
    find(filter) {
      let rows = activities.filter((a) => String(a.issue) === String(filter.issue));
      let skipVal = 0;
      let limitVal = rows.length;
      const q = {
        sort() {
          rows = [...rows].sort((a, b) => {
            const diff = b.createdAt.getTime() - a.createdAt.getTime();
            return diff !== 0 ? diff : String(b._id).localeCompare(String(a._id));
          });
          return q;
        },
        skip(n) { skipVal = n; return q; },
        limit(n) { limitVal = n; return q; },
        populate() { return q; },
        then(resolve, reject) {
          return Promise.resolve(rows.slice(skipVal, skipVal + limitVal).map(populateActivity)).then(
            resolve,
            reject,
          );
        },
      };
      return q;
    },
    countDocuments(filter) {
      return Promise.resolve(activities.filter((a) => String(a.issue) === String(filter.issue)).length);
    },
  };

  return {
    admin,
    dev1,
    dev2,
    UserModel,
    IssueModel,
    CommentModel,
    ActivityLogModel,
    reset() {
      issues = [];
      comments = [];
      activities = [];
    },
    getActivities: () => activities,
    getCommentsCount: () => comments.length,
  };
}

describe('ActivityLog Model, Service Validation, Automatic Lifecycle Events & Retention', () => {
  it('enforces ActivityLog schema, append-only immutability, timestamps, and indexes', async () => {
    const issueId = new mongoose.Types.ObjectId();
    const actorId = new mongoose.Types.ObjectId();

    assert.equal(ACTIVITY_ACTION_VALUES.length, 10);
    assert.equal(ActivityLog.schema.path('issue').options.immutable, true);
    assert.equal(ActivityLog.schema.path('action').options.immutable, true);
    assert.equal(ActivityLog.schema.path('actor').options.immutable, true);
    assert.deepEqual(ActivityLog.schema.options.timestamps, { createdAt: true, updatedAt: false });

    const indexes = ActivityLog.schema.indexes().map(([spec]) => JSON.stringify(spec));
    assert.ok(indexes.includes(JSON.stringify({ issue: 1, createdAt: -1, _id: -1 })));
    assert.ok(indexes.includes(JSON.stringify({ createdAt: -1, _id: -1 })));

    const invalid = new ActivityLog({
      issue: issueId,
      issueId: 'FF-A1B2C3D4',
      actor: actorId,
      action: 'made_up_action',
    });
    await assert.rejects(() => invalid.validate(), (err) => Boolean(err.errors.action));
  });

  it('validates internal metadata cleanly in activity.service.js and rejects invalid payloads', async () => {
    const stores = createActivityTestStores();
    const activityService = createActivityService({
      ActivityLogModel: stores.ActivityLogModel,
      IssueModel: stores.IssueModel,
      UserModel: stores.UserModel,
    });

    await assert.rejects(
      () =>
        activityService.recordActivity({
          issue: new mongoose.Types.ObjectId(),
          issueId: 'FF-A1B2C3D4',
          actor: stores.admin._id,
          action: 'invalid_action',
        }),
      (err) => err.statusCode === 500,
    );

    await assert.rejects(
      () =>
        activityService.recordActivity({
          issue: new mongoose.Types.ObjectId(),
          issueId: 'FF-A1B2C3D4',
          actor: stores.admin._id,
          action: ACTIVITY_ACTIONS.COMMENT_ADDED,
          changes: [{ field: 'title', previousValue: 'a', newValue: 'b' }],
          comment: null,
        }),
      (err) => err.statusCode === 500,
    );
  });

  describe('Automatic activity generation, no-op suppression, and timeline API', () => {
    const testEnv = validateEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
      CLIENT_URL: 'http://localhost:5173',
      JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase5_123456!',
    });

    const stores = createActivityTestStores();
    const tokens = {
      admin: signAccessToken({ userId: stores.admin._id, secret: testEnv.JWT_SECRET }),
      dev1: signAccessToken({ userId: stores.dev1._id, secret: testEnv.JWT_SECRET }),
    };
    let server;
    let baseUrl;

    before(async () => {
      const app = createApp({
        env: testEnv,
        UserModel: stores.UserModel,
        IssueModel: stores.IssueModel,
        CommentModel: stores.CommentModel,
        ActivityLogModel: stores.ActivityLogModel,
        runTransactionFn: async (fn) => fn({ id: 'mock-session' }),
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

    it('records all 10 lifecycle action types accurately and skips failed or no-op mutations', async () => {
      // No public endpoint exists to create or delete activity directly
      assert.equal(
        (
          await fetch(`${baseUrl}/api/activities`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
            body: JSON.stringify({ action: 'issue_created' }),
          })
        ).status,
        404,
      );

      // 1. issue_created
      const createRes = await fetch(`${baseUrl}/api/issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.dev1}` },
        body: JSON.stringify({
          title: 'Initial issue title',
          description: 'Initial issue description text.',
          priority: 'low',
        }),
      });
      assert.equal(createRes.status, 201);
      const issueId = (await createRes.json()).data.issue.id;

      // 2. Failed op (developer changing priority -> 403) creates NO event
      const devPriorityAttempt = await fetch(`${baseUrl}/api/issues/${issueId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.dev1}` },
        body: JSON.stringify({ priority: 'critical' }),
      });
      assert.equal(devPriorityAttempt.status, 403);
      assert.equal(stores.getActivities().length, 1);

      // 3. No-op edit (identical title) creates NO event
      const noopEdit = await fetch(`${baseUrl}/api/issues/${issueId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ title: 'Initial issue title' }),
      });
      assert.equal(noopEdit.status, 200);
      assert.equal(stores.getActivities().length, 1);

      // 4. Combined title + priority edit records BOTH issue_updated and priority_changed
      const comboEdit = await fetch(`${baseUrl}/api/issues/${issueId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ title: 'Updated issue title', priority: 'high' }),
      });
      assert.equal(comboEdit.status, 200);
      assert.equal(stores.getActivities().length, 3);

      // 5. Assignment -> Reassignment -> Repeat (no-op) -> Unassignment
      await fetch(`${baseUrl}/api/issues/${issueId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ assigneeId: String(stores.dev1._id) }),
      });
      await fetch(`${baseUrl}/api/issues/${issueId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ assigneeId: String(stores.dev2._id) }),
      });
      // Repeat same dev2 -> no-op
      await fetch(`${baseUrl}/api/issues/${issueId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ assigneeId: String(stores.dev2._id) }),
      });
      await fetch(`${baseUrl}/api/issues/${issueId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ assigneeId: null }),
      });
      await fetch(`${baseUrl}/api/issues/${issueId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ assigneeId: String(stores.dev1._id) }),
      });

      // 6. Status transitions: open -> in_progress -> resolved -> reopen -> open
      await fetch(`${baseUrl}/api/issues/${issueId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.dev1}` },
        body: JSON.stringify({ status: 'in_progress' }),
      });
      // Repeat in_progress -> no-op
      await fetch(`${baseUrl}/api/issues/${issueId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.dev1}` },
        body: JSON.stringify({ status: 'in_progress' }),
      });
      await fetch(`${baseUrl}/api/issues/${issueId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.dev1}` },
        body: JSON.stringify({ status: 'resolved' }),
      });
      await fetch(`${baseUrl}/api/issues/${issueId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ status: 'open' }),
      });

      // 7. Comment added
      await fetch(`${baseUrl}/api/issues/${issueId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.dev1}` },
        body: JSON.stringify({ content: 'Secretive comment text not copied into activity' }),
      });

      // Retrieve activity timeline and verify order + resolved assignee summaries
      const timelineRes = await fetch(`${baseUrl}/api/issues/${issueId}/activity?page=1&limit=20`, {
        headers: { Authorization: `Bearer ${tokens.dev1}` },
      });
      assert.equal(timelineRes.status, 200);
      const timelineBody = await timelineRes.json();
      const recordedActions = timelineBody.data.activities.map((a) => a.action);
      assert.deepEqual(recordedActions, [
        'comment_added',
        'issue_reopened',
        'status_changed',
        'status_changed',
        'issue_assigned',
        'issue_unassigned',
        'issue_reassigned',
        'issue_assigned',
        'priority_changed',
        'issue_updated',
        'issue_created',
      ]);

      const commentAct = timelineBody.data.activities.find((a) => a.action === 'comment_added');
      assert.ok(commentAct.comment);
      assert.equal(JSON.stringify(commentAct).includes('Secretive comment text'), false);

      const reassignAct = timelineBody.data.activities.find((a) => a.action === 'issue_reassigned');
      assert.equal(reassignAct.changes[0].previousUser.name, 'Dev One');
      assert.equal(reassignAct.changes[0].newUser.name, 'Dev Two');

      // 8. Delete removes issue & comments, retains activity + appends issue_deleted, and /activity returns 404
      assert.equal(stores.getCommentsCount(), 1);
      const delRes = await fetch(`${baseUrl}/api/issues/${issueId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokens.admin}` },
      });
      assert.equal(delRes.status, 200);
      assert.equal(stores.getCommentsCount(), 0);
      assert.equal(stores.getActivities().at(-1).action, 'issue_deleted');
      assert.equal(stores.getActivities().length, 12);

      const postDeleteTimeline = await fetch(`${baseUrl}/api/issues/${issueId}/activity`, {
        headers: { Authorization: `Bearer ${tokens.admin}` },
      });
      assert.equal(postDeleteTimeline.status, 404);
    });
  });
});
