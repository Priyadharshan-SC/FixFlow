import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import { COMMENT_MAX_LENGTH } from '../src/constants/activity.constants.js';
import { Comment, formatPublicComment } from '../src/models/Comment.js';
import { signAccessToken } from '../src/utils/jwt.js';

function createCommentTestStores() {
  const admin = {
    _id: new mongoose.Types.ObjectId('680000000000000000000001'),
    name: 'Admin User',
    email: 'admin.comment@example.com',
    password: '$2a$12$neverExposedAdminHash',
    role: 'admin',
  };
  const devA = {
    _id: new mongoose.Types.ObjectId('680000000000000000000002'),
    name: 'Dev Alpha',
    email: 'deva.comment@example.com',
    password: '$2a$12$neverExposedDevAHash',
    role: 'developer',
  };
  const users = [admin, devA];
  let issues = [];
  let comments = [];
  let activities = [];

  const makeQuery = (value) => {
    const p = Promise.resolve(value);
    p.select = () => p;
    p.populate = () => p;
    p.session = () => p;
    return p;
  };

  const populateComment = (c) => {
    if (!c) return null;
    const author = users.find((u) => String(u._id) === String(c.author));
    return {
      ...c,
      author: author ? { _id: author._id, name: author.name, role: author.role } : c.author,
    };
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
    seed(doc) {
      issues.push({ commentRevision: 0, ...doc });
    },
    getRaw(id) {
      return issues.find((i) => String(i._id) === String(id)) ?? null;
    },
    findById(id) {
      const match = issues.find((i) => String(i._id) === String(id)) ?? null;
      return makeQuery(match ? { ...match } : null);
    },
    findOneAndUpdate(cond, update) {
      const idx = issues.findIndex((i) => String(i._id) === String(cond._id));
      if (idx === -1) return makeQuery(null);
      const revInc = update?.$inc?.commentRevision ?? 0;
      issues[idx] = {
        ...issues[idx],
        commentRevision: (issues[idx].commentRevision ?? 0) + revInc,
      };
      return makeQuery({ ...issues[idx] });
    },
  };

  const CommentModel = {
    async create(docs) {
      const list = Array.isArray(docs) ? docs : [docs];
      const now = new Date();
      const created = list.map((d) => {
        const record = {
          _id: d._id ?? new mongoose.Types.ObjectId(),
          issue: d.issue,
          author: d.author,
          content: d.content,
          createdAt: d.createdAt ?? new Date(now.getTime() + comments.length),
          updatedAt: d.updatedAt ?? new Date(now.getTime() + comments.length),
        };
        comments.push(record);
        return populateComment(record);
      });
      return Array.isArray(docs) ? created : created[0];
    },
    findById(id) {
      const match = comments.find((c) => String(c._id) === String(id)) ?? null;
      return makeQuery(populateComment(match));
    },
    find(filter) {
      let rows = comments.filter((c) => String(c.issue) === String(filter.issue));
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
          return Promise.resolve(rows.slice(skipVal, skipVal + limitVal).map(populateComment)).then(
            resolve,
            reject,
          );
        },
      };
      return q;
    },
    countDocuments(filter) {
      return Promise.resolve(comments.filter((c) => String(c.issue) === String(filter.issue)).length);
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
      const saved = list.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d, createdAt: new Date() }));
      activities.push(...saved);
      return Array.isArray(docs) ? saved : saved[0];
    },
  };

  return {
    admin,
    devA,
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
  };
}

describe('Comment Model and Comment APIs', () => {
  it('validates Comment schema, immutability, index, and sanitization', async () => {
    const issueId = new mongoose.Types.ObjectId();
    const authorId = new mongoose.Types.ObjectId();

    const valid = new Comment({
      issue: issueId,
      author: authorId,
      content: '   Investigating root cause in auth middleware.   ',
    });
    await valid.validate();
    assert.equal(valid.content, 'Investigating root cause in auth middleware.');

    // Missing required fields & empty / whitespace-only / oversized content rejected
    await assert.rejects(() => new Comment({}).validate(), (err) => {
      assert.ok(err.errors.issue);
      assert.ok(err.errors.author);
      assert.ok(err.errors.content);
      return true;
    });

    await assert.rejects(
      () => new Comment({ issue: issueId, author: authorId, content: '    ' }).validate(),
      (err) => Boolean(err.errors.content),
    );

    await assert.rejects(
      () =>
        new Comment({
          issue: issueId,
          author: authorId,
          content: 'C'.repeat(COMMENT_MAX_LENGTH + 1),
        }).validate(),
      (err) => Boolean(err.errors.content),
    );

    // Immutable issue and author fields & expected compound index
    assert.equal(Comment.schema.path('issue').options.immutable, true);
    assert.equal(Comment.schema.path('author').options.immutable, true);
    valid.isNew = false;
    valid.issue = new mongoose.Types.ObjectId();
    valid.author = new mongoose.Types.ObjectId();
    assert.equal(String(valid.issue), String(issueId));
    assert.equal(String(valid.author), String(authorId));

    const indexes = Comment.schema.indexes().map(([spec]) => JSON.stringify(spec));
    assert.ok(indexes.includes(JSON.stringify({ issue: 1, createdAt: -1, _id: -1 })));

    const sanitized = formatPublicComment({
      _id: new mongoose.Types.ObjectId(),
      issue: issueId,
      author: {
        _id: authorId,
        name: 'Safe Author',
        role: 'developer',
        password: '$2a$12$hiddenHashValue',
      },
      content: 'Plain text output',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    assert.equal('password' in sanitized.author, false);
    assert.deepEqual(Object.keys(sanitized.author).sort(), ['id', 'name', 'role']);
  });

  describe('POST and GET /api/issues/:id/comments endpoints (mocked repositories)', () => {
    const testEnv = validateEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
      CLIENT_URL: 'http://localhost:5173',
      JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase5_123456!',
    });

    const stores = createCommentTestStores();
    const tokens = {
      admin: signAccessToken({ userId: stores.admin._id, secret: testEnv.JWT_SECRET }),
      devA: signAccessToken({ userId: stores.devA._id, secret: testEnv.JWT_SECRET }),
    };

    let server;
    let baseUrl;
    let openIssueId;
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
      openIssueId = new mongoose.Types.ObjectId('690000000000000000000011');
      resolvedIssueId = new mongoose.Types.ObjectId('690000000000000000000012');
      const created = new Date('2026-12-16T00:00:00.000Z');
      stores.IssueModel.seed({
        _id: openIssueId,
        issueId: 'FF-C0000001',
        title: 'Open issue for comments',
        description: 'Description for testing issue comments.',
        status: 'open',
        priority: 'medium',
        reporter: stores.devA._id,
        assignee: null,
        resolvedAt: null,
        createdAt: created,
        updatedAt: created,
      });
      stores.IssueModel.seed({
        _id: resolvedIssueId,
        issueId: 'FF-C0000002',
        title: 'Resolved issue accepting follow-up comments',
        description: 'Resolved issue for follow-up comment tests.',
        status: 'resolved',
        priority: 'high',
        reporter: stores.admin._id,
        assignee: stores.devA._id,
        resolvedAt: created,
        createdAt: created,
        updatedAt: created,
      });
    });

    it('allows admin and developer comments on open and resolved issues, records activity, and enforces immutability', async () => {
      const devRes = await fetch(`${baseUrl}/api/issues/${openIssueId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.devA}` },
        body: JSON.stringify({ content: 'First developer observation.' }),
      });
      assert.equal(devRes.status, 201);
      const devBody = await devRes.json();
      assert.equal(devBody.data.comment.author.id, String(stores.devA._id));
      assert.equal(devBody.data.comment.author.role, 'developer');
      assert.equal('password' in devBody.data.comment.author, false);

      // Adding a comment increments internal commentRevision without exposing it
      assert.equal(stores.IssueModel.getRaw(openIssueId).commentRevision, 1);

      const adminResolvedRes = await fetch(`${baseUrl}/api/issues/${resolvedIssueId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ content: 'Follow-up post-resolution audit note.' }),
      });
      assert.equal(adminResolvedRes.status, 201);
      assert.equal(stores.getActivities().length, 2);
      assert.equal(stores.getActivities()[0].action, 'comment_added');

      // Comments have no edit or individual delete public routes
      const commentId = devBody.data.comment.id;
      const patchAttempt = await fetch(`${baseUrl}/api/issues/${openIssueId}/comments/${commentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.devA}` },
        body: JSON.stringify({ content: 'Edited' }),
      });
      assert.equal(patchAttempt.status, 404);
    });

    it('rejects unauthenticated, nonexistent, invalid ID, empty/whitespace, oversized, and spoofing requests', async () => {
      assert.equal(
        (await fetch(`${baseUrl}/api/issues/${openIssueId}/comments`, { method: 'POST' })).status,
        401,
      );
      assert.equal(
        (await fetch(`${baseUrl}/api/issues/${openIssueId}/comments`)).status,
        401,
      );

      assert.equal(
        (
          await fetch(`${baseUrl}/api/issues/not-an-id/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.devA}` },
            body: JSON.stringify({ content: 'Hello' }),
          })
        ).status,
        400,
      );

      assert.equal(
        (
          await fetch(`${baseUrl}/api/issues/${new mongoose.Types.ObjectId()}/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.devA}` },
            body: JSON.stringify({ content: 'Missing issue' }),
          })
        ).status,
        404,
      );

      for (const badBody of [
        {},
        { content: '' },
        { content: '    \n\t  ' },
        { content: 'A'.repeat(COMMENT_MAX_LENGTH + 1) },
        { content: 'Spoof author', author: String(stores.admin._id) },
        { content: 'Spoof issue', issue: String(resolvedIssueId) },
        { content: 'Spoof role', role: 'admin' },
        { content: 'Spoof timestamp', createdAt: new Date().toISOString() },
      ]) {
        const res = await fetch(`${baseUrl}/api/issues/${openIssueId}/comments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.devA}` },
          body: JSON.stringify(badBody),
        });
        assert.equal(res.status, 400);
      }
    });

    it('retrieves paginated newest-first comments isolated per issue with 404/400 validation', async () => {
      for (const text of ['Comment 1', 'Comment 2', 'Comment 3']) {
        await fetch(`${baseUrl}/api/issues/${openIssueId}/comments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.devA}` },
          body: JSON.stringify({ content: text }),
        });
      }
      await fetch(`${baseUrl}/api/issues/${resolvedIssueId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.admin}` },
        body: JSON.stringify({ content: 'Other issue comment' }),
      });

      const page1 = await fetch(`${baseUrl}/api/issues/${openIssueId}/comments?page=1&limit=2`, {
        headers: { Authorization: `Bearer ${tokens.admin}` },
      });
      const body1 = await page1.json();
      assert.equal(page1.status, 200);
      assert.equal(body1.data.comments.length, 2);
      assert.equal(body1.data.comments[0].content, 'Comment 3');
      assert.equal(body1.data.comments[1].content, 'Comment 2');
      assert.deepEqual(body1.data.pagination, {
        page: 1,
        limit: 2,
        totalItems: 3,
        totalPages: 2,
        hasNextPage: true,
        hasPreviousPage: false,
      });

      // Empty comment list for issue without comments -> empty after checking nonexistent vs fresh issue
      const freshIssueId = new mongoose.Types.ObjectId();
      stores.IssueModel.seed({
        _id: freshIssueId,
        issueId: 'FF-C0000003',
        title: 'Fresh issue with zero comments',
        description: 'Checking empty paginated comment response.',
        status: 'open',
        priority: 'low',
        reporter: stores.devA._id,
        assignee: null,
        resolvedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const emptyRes = await fetch(`${baseUrl}/api/issues/${freshIssueId}/comments`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      const emptyBody = await emptyRes.json();
      assert.equal(emptyRes.status, 200);
      assert.deepEqual(emptyBody.data.comments, []);
      assert.equal(emptyBody.data.pagination.totalItems, 0);

      // Nonexistent issue & invalid pagination
      assert.equal(
        (
          await fetch(`${baseUrl}/api/issues/${new mongoose.Types.ObjectId()}/comments`, {
            headers: { Authorization: `Bearer ${tokens.devA}` },
          })
        ).status,
        404,
      );

      for (const badQuery of ['limit=0', 'limit=101', 'page=-1', 'extra=true']) {
        assert.equal(
          (
            await fetch(`${baseUrl}/api/issues/${openIssueId}/comments?${badQuery}`, {
              headers: { Authorization: `Bearer ${tokens.devA}` },
            })
          ).status,
          400,
        );
      }
    });
  });
});
