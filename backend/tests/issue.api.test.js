import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import { createIssueService } from '../src/services/issue.service.js';
import { signAccessToken } from '../src/utils/jwt.js';

function createApiTestStores() {
  const admin = {
    _id: new mongoose.Types.ObjectId('660000000000000000000001'),
    name: 'Admin Alice',
    email: 'alice.admin@example.com',
    password: '$2a$12$secretAdminHashNeverExposed',
    role: 'admin',
  };
  const devA = {
    _id: new mongoose.Types.ObjectId('660000000000000000000002'),
    name: 'Bob Developer',
    email: 'bob.dev@example.com',
    password: '$2a$12$secretDevAHashNeverExposed',
    role: 'developer',
  };
  const devB = {
    _id: new mongoose.Types.ObjectId('660000000000000000000003'),
    name: 'Charlie Developer',
    email: 'charlie.dev@example.com',
    password: '$2a$12$secretDevBHashNeverExposed',
    role: 'developer',
  };
  const users = [admin, devA, devB];
  let issues = [];
  let collisionCountOnCreate = 0;

  const matchesValue = (actual, expected) => {
    if (expected instanceof RegExp) {
      return expected.test(String(actual ?? ''));
    }
    if (expected && typeof expected === 'object' && '$regex' in expected) {
      const rx = new RegExp(expected.$regex, expected.$options ?? '');
      return rx.test(String(actual ?? ''));
    }
    if (expected === null) {
      return actual === null || actual === undefined;
    }
    if (expected && typeof expected === 'object' && '$ne' in expected) {
      return actual != expected.$ne;
    }
    if (expected && typeof expected === 'object' && '$in' in expected) {
      return expected.$in.some((v) => String(v) === String(actual));
    }
    return String(actual) === String(expected);
  };

  const matchesFilter = (doc, filter) => {
    if (!filter || Object.keys(filter).length === 0) return true;
    for (const [key, val] of Object.entries(filter)) {
      if (key === '$and') {
        if (!val.every((sub) => matchesFilter(doc, sub))) return false;
      } else if (key === '$or') {
        if (!val.some((sub) => matchesFilter(doc, sub))) return false;
      } else if (!matchesValue(doc[key], val)) {
        return false;
      }
    }
    return true;
  };

  const populateDoc = (doc) => {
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
      const p = Promise.resolve(match ? { _id: match._id, name: match.name, email: match.email, role: match.role } : null);
      p.select = () => p;
      p.session = () => p;
      return p;
    },
    find(filter) {
      let rows = users.filter((u) => matchesFilter(u, filter));
      let skipVal = 0;
      let limitVal = rows.length;
      const queryObj = {
        select() { return queryObj; },
        session() { return queryObj; },
        sort(spec) {
          const [[k, dir]] = Object.entries(spec);
          rows = [...rows].sort((a, b) => {
            const cmp = String(a[k]).localeCompare(String(b[k]));
            if (cmp !== 0) return cmp * dir;
            return String(a._id).localeCompare(String(b._id)) * dir;
          });
          return queryObj;
        },
        skip(n) { skipVal = n; return queryObj; },
        limit(n) { limitVal = n; return queryObj; },
        then(resolve, reject) {
          return Promise.resolve(
            rows.slice(skipVal, skipVal + limitVal).map((u) => ({
              _id: u._id,
              name: u.name,
              email: u.email,
              role: u.role,
            })),
          ).then(resolve, reject);
        },
      };
      return queryObj;
    },
    countDocuments(filter) {
      return Promise.resolve(users.filter((u) => matchesFilter(u, filter)).length);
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

  const compareValues = (a, b) => {
    if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b));
  };

  const IssueModel = {
    reset() {
      issues = [];
      collisionCountOnCreate = 0;
    },
    seed(doc) {
      issues.push({ ...doc });
    },
    setCollisionCount(n) {
      collisionCountOnCreate = n;
    },
    async create(dataOrList) {
      const list = Array.isArray(dataOrList) ? dataOrList : [dataOrList];
      const results = [];
      for (const data of list) {
        if (collisionCountOnCreate > 0) {
          collisionCountOnCreate -= 1;
          const dup = new Error('E11000 duplicate key error collection: fixflow.issues index: issueId_1');
          dup.code = 11000;
          dup.keyPattern = { issueId: 1 };
          throw dup;
        }
        if (issues.some((i) => i.issueId === data.issueId)) {
          const dup = new Error('E11000 duplicate key error');
          dup.code = 11000;
          dup.keyPattern = { issueId: 1 };
          throw dup;
        }
        const created = {
          _id: data._id ?? new mongoose.Types.ObjectId(),
          ...data,
          createdAt: data.createdAt ?? new Date(),
          updatedAt: data.updatedAt ?? new Date(),
        };
        issues.push(created);
        results.push(populateDoc(created));
      }
      return Array.isArray(dataOrList) ? results : results[0];
    },
    find(filter) {
      let rows = issues.filter((doc) => matchesFilter(doc, filter));
      let skipVal = 0;
      let limitVal = rows.length;
      const q = {
        sort(spec) {
          const entries = Object.entries(spec);
          rows = [...rows].sort((a, b) => {
            for (const [k, dir] of entries) {
              const cmp = compareValues(a[k], b[k]);
              if (cmp !== 0) return cmp * dir;
            }
            return 0;
          });
          return q;
        },
        skip(n) { skipVal = n; return q; },
        limit(n) { limitVal = n; return q; },
        populate() { return q; },
        then(resolve, reject) {
          return Promise.resolve(rows.slice(skipVal, skipVal + limitVal).map(populateDoc)).then(
            resolve,
            reject,
          );
        },
      };
      return q;
    },
    async aggregate(pipeline) {
      let rows = [...issues];
      for (const stage of pipeline) {
        if ('$match' in stage) {
          rows = rows.filter((doc) => matchesFilter(doc, stage.$match));
        } else if ('$addFields' in stage) {
          const branches = stage.$addFields.priorityRank.$switch.branches;
          rows = rows.map((doc) => {
            const matched = branches.find((b) => doc.priority === b.case.$eq[1]);
            return { ...doc, priorityRank: matched ? matched.then : 0 };
          });
        } else if ('$sort' in stage) {
          const entries = Object.entries(stage.$sort);
          rows = [...rows].sort((a, b) => {
            for (const [k, dir] of entries) {
              const cmp = compareValues(a[k], b[k]);
              if (cmp !== 0) return cmp * dir;
            }
            return 0;
          });
        } else if ('$skip' in stage) {
          rows = rows.slice(stage.$skip);
        } else if ('$limit' in stage) {
          rows = rows.slice(0, stage.$limit);
        }
      }
      return rows;
    },
    async populate(docs) {
      if (Array.isArray(docs)) return docs.map(populateDoc);
      return populateDoc(docs);
    },
    countDocuments(filter) {
      return Promise.resolve(issues.filter((doc) => matchesFilter(doc, filter)).length);
    },
    findById(id) {
      const match = issues.find((i) => String(i._id) === String(id)) ?? null;
      const p = Promise.resolve(populateDoc(match));
      p.populate = () => p;
      p.session = () => p;
      return p;
    },
    findOneAndUpdate(cond, update) {
      const idx = issues.findIndex((doc) => matchesFilter(doc, cond));
      if (idx === -1) {
        const p = Promise.resolve(null);
        p.populate = () => p;
        p.session = () => p;
        return p;
      }
      issues[idx] = { ...issues[idx], ...(update.$set ?? {}), updatedAt: new Date() };
      const p = Promise.resolve(populateDoc(issues[idx]));
      p.populate = () => p;
      p.session = () => p;
      return p;
    },
    findOneAndDelete(cond) {
      const idx = issues.findIndex((i) => String(i._id) === String(cond._id));
      if (idx === -1) return Promise.resolve(null);
      const [removed] = issues.splice(idx, 1);
      return Promise.resolve(removed);
    },
  };

  return { admin, devA, devB, UserModel, IssueModel, CommentModel, ActivityLogModel };
}

describe('Phase 4 Issue & Developer Directory APIs (mocked repositories)', () => {
  const testEnv = validateEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGO_URI: 'mongodb://localhost:27017/fixflow_test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'TestOnlySecretKeyForFixFlowPhase4_123456!',
  });

  const stores = createApiTestStores();
  const tokens = {
    admin: signAccessToken({ userId: stores.admin._id, secret: testEnv.JWT_SECRET }),
    devA: signAccessToken({ userId: stores.devA._id, secret: testEnv.JWT_SECRET }),
    devB: signAccessToken({ userId: stores.devB._id, secret: testEnv.JWT_SECRET }),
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
    stores.IssueModel.reset();
  });

  describe('POST /api/issues (creation, spoofing prevention, collision retry)', () => {
    it('creates an issue for developer/admin with defaults and rejects spoofing/invalid inputs', async () => {
      const res = await fetch(`${baseUrl}/api/issues`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens.devA}`,
        },
        body: JSON.stringify({
          title: 'Login API fails unexpectedly',
          description: 'Submitting valid credentials returns an unexpected 500 response.',
          priority: 'high',
        }),
      });
      const body = await res.json();
      assert.equal(res.status, 201);
      assert.equal(body.success, true);
      assert.match(body.data.issue.issueId, /^FF-[0-9A-F]{8}$/);
      assert.equal(body.data.issue.status, 'open');
      assert.equal(body.data.issue.priority, 'high');
      assert.equal(body.data.issue.assignee, null);
      assert.equal(body.data.issue.resolvedAt, null);
      assert.equal(body.data.issue.reporter.id, String(stores.devA._id));
      assert.equal('password' in body.data.issue.reporter, false);

      // Spoofing / unauthorized fields rejected with HTTP 400
      for (const spoofPayload of [
        {
          title: 'Spoof reporter',
          description: 'Trying to pass reporter ID explicitly.',
          reporter: String(stores.admin._id),
        },
        {
          title: 'Spoof status',
          description: 'Trying to skip open and start resolved.',
          status: 'resolved',
        },
        {
          title: 'Spoof assignee',
          description: 'Trying to self-assign during creation.',
          assignee: String(stores.devA._id),
        },
        {
          title: 'Spoof issueId',
          description: 'Trying to choose custom issueId.',
          issueId: 'FF-12345678',
        },
        {
          title: 'Spoof resolvedAt',
          description: 'Trying to pass resolvedAt directly.',
          resolvedAt: new Date().toISOString(),
        },
        {
          title: 'Bad',
          description: 'Too short',
        },
      ]) {
        const badRes = await fetch(`${baseUrl}/api/issues`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokens.devA}`,
          },
          body: JSON.stringify(spoofPayload),
        });
        assert.equal(badRes.status, 400);
      }
    });

    it('retries duplicate issueId collisions cleanly up to bounded limit', async () => {
      stores.IssueModel.setCollisionCount(2);
      const res = await fetch(`${baseUrl}/api/issues`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens.admin}`,
        },
        body: JSON.stringify({
          title: 'Collision retry test issue',
          description: 'Verifies bounded duplicate issueId retries succeed cleanly.',
        }),
      });
      assert.equal(res.status, 201);

      const exhaustedService = createIssueService({
        IssueModel: stores.IssueModel,
        UserModel: stores.UserModel,
        CommentModel: stores.CommentModel,
        ActivityLogModel: stores.ActivityLogModel,
        runTransactionFn: async (fn) => fn({ id: 'mock-session' }),
        generateIdFn: () => 'FF-DEADBEEF',
      });
      stores.IssueModel.setCollisionCount(5);
      await assert.rejects(
        () =>
          exhaustedService.createIssue({
            title: 'Exhausted collisions',
            description: 'Should fail cleanly after 5 duplicate collisions.',
            priority: 'medium',
            actor: { id: String(stores.admin._id), role: 'admin' },
          }),
        (err) => err.statusCode === 500,
      );
    });
  });

  describe('GET /api/issues & GET /api/issues/:id (search, filter, sort, pagination)', () => {
    const seedIssues = () => {
      const baseTime = new Date('2026-12-16T00:00:00.000Z').getTime();
      stores.IssueModel.seed({
        _id: new mongoose.Types.ObjectId('670000000000000000000011'),
        issueId: 'FF-AAAA1111',
        title: 'Low priority UI tweak',
        description: 'Adjust padding in header component (minor).',
        status: 'open',
        priority: 'low',
        reporter: stores.devA._id,
        assignee: null,
        resolvedAt: null,
        createdAt: new Date(baseTime + 1000),
        updatedAt: new Date(baseTime + 1000),
      });
      stores.IssueModel.seed({
        _id: new mongoose.Types.ObjectId('670000000000000000000012'),
        issueId: 'FF-BBBB2222',
        title: 'Critical auth outage',
        description: 'Regex chars [test.*+] inside description for escaping check.',
        status: 'in_progress',
        priority: 'critical',
        reporter: stores.devB._id,
        assignee: stores.devA._id,
        resolvedAt: null,
        createdAt: new Date(baseTime + 2000),
        updatedAt: new Date(baseTime + 2000),
      });
      stores.IssueModel.seed({
        _id: new mongoose.Types.ObjectId('670000000000000000000013'),
        issueId: 'FF-CCCC3333',
        title: 'High priority DB timeout',
        description: 'Connection timeout on reporting query.',
        status: 'open',
        priority: 'high',
        reporter: stores.devA._id,
        assignee: stores.devB._id,
        resolvedAt: null,
        createdAt: new Date(baseTime + 2000), // Same timestamp as #12 for deterministic tiebreak test
        updatedAt: new Date(baseTime + 2000),
      });
      stores.IssueModel.seed({
        _id: new mongoose.Types.ObjectId('670000000000000000000014'),
        issueId: 'FF-DDDD4444',
        title: 'Medium resolved bug',
        description: 'Resolved issue archived cleanly.',
        status: 'resolved',
        priority: 'medium',
        reporter: stores.devB._id,
        assignee: stores.devA._id,
        resolvedAt: new Date(baseTime + 4000),
        createdAt: new Date(baseTime + 3000),
        updatedAt: new Date(baseTime + 4000),
      });
    };

    it('supports search (literal regex escaping), filters, unassigned, pagination, and business priority sorting', async () => {
      seedIssues();

      // Business priority descending: critical -> high -> medium -> low
      const prioDescRes = await fetch(`${baseUrl}/api/issues?sortBy=priority&sortOrder=desc`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      const prioDesc = await prioDescRes.json();
      assert.equal(prioDescRes.status, 200);
      assert.deepEqual(
        prioDesc.data.issues.map((i) => i.priority),
        ['critical', 'high', 'medium', 'low'],
      );

      // Business priority ascending: low -> medium -> high -> critical
      const prioAscRes = await fetch(`${baseUrl}/api/issues?sortBy=priority&sortOrder=asc`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      const prioAsc = await prioAscRes.json();
      assert.deepEqual(
        prioAsc.data.issues.map((i) => i.priority),
        ['low', 'medium', 'high', 'critical'],
      );

      // Escaped regex metacharacters match literally instead of acting as wildcard
      const regexSearch = await fetch(
        `${baseUrl}/api/issues?search=${encodeURIComponent('[test.*+]')}`,
        { headers: { Authorization: `Bearer ${tokens.devA}` } },
      );
      const regexBody = await regexSearch.json();
      assert.equal(regexBody.data.issues.length, 1);
      assert.equal(regexBody.data.issues[0].issueId, 'FF-BBBB2222');

      // Search by issueId
      const idSearch = await fetch(`${baseUrl}/api/issues?search=FF-CCCC3333`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      assert.equal((await idSearch.json()).data.issues[0].issueId, 'FF-CCCC3333');

      // Filter combinations: status=open + assignee=unassigned + reportedByMe=true
      const unassignedOpen = await fetch(
        `${baseUrl}/api/issues?status=open&assignee=unassigned&reportedByMe=true`,
        { headers: { Authorization: `Bearer ${tokens.devA}` } },
      );
      const unassignedBody = await unassignedOpen.json();
      assert.equal(unassignedBody.data.issues.length, 1);
      assert.equal(unassignedBody.data.issues[0].issueId, 'FF-AAAA1111');

      // assignedToMe=true filters assigned issues; assignedToMe=false & reportedByMe=false must NOT act as true
      const trueAssigned = await fetch(`${baseUrl}/api/issues?assignedToMe=true`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      assert.equal((await trueAssigned.json()).data.pagination.totalItems, 2);

      const falseBool = await fetch(`${baseUrl}/api/issues?assignedToMe=false&reportedByMe=false`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      assert.equal((await falseBool.json()).data.pagination.totalItems, 4);

      // Pagination page 2 with limit 2
      const page2 = await fetch(`${baseUrl}/api/issues?page=2&limit=2&sortBy=createdAt&sortOrder=desc`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      const page2Body = await page2.json();
      assert.equal(page2Body.data.issues.length, 2);
      assert.deepEqual(page2Body.data.pagination, {
        page: 2,
        limit: 2,
        totalItems: 4,
        totalPages: 2,
        hasNextPage: false,
        hasPreviousPage: true,
      });
      // Tiebreak check for equal createdAt between #13 and #12 (desc _id -> #12 is on page 2)
      assert.equal(page2Body.data.issues[0].issueId, 'FF-BBBB2222');

      // Empty result set
      const emptyRes = await fetch(`${baseUrl}/api/issues?search=nonexistent_xyz_term`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      const emptyBody = await emptyRes.json();
      assert.equal(emptyRes.status, 200);
      assert.deepEqual(emptyBody.data.issues, []);
      assert.equal(emptyBody.data.pagination.totalItems, 0);
      assert.equal(emptyBody.data.pagination.totalPages, 0);
    });

    it('rejects conflicting filters, invalid pagination, bad sortBy, and operator injection with HTTP 400', async () => {
      for (const badQuery of [
        `assignee=${stores.devA._id}&assignedToMe=true`,
        `reporter=${stores.devA._id}&reportedByMe=true`,
        'page=0',
        'page=-1',
        'page=1.5',
        'limit=101',
        'page=200&limit=100', // offset 19900 > 10000
        'sortBy=title',
        'assignedToMe=yes',
        'reportedByMe=yes',
        'assignedToMe=1',
        'reportedByMe=0',
        'status[$ne]=open',
        'search[$regex]=.*',
        'unknownParam=1',
      ]) {
        const res = await fetch(`${baseUrl}/api/issues?${badQuery}`, {
          headers: { Authorization: `Bearer ${tokens.devA}` },
        });
        assert.equal(res.status, 400, `Expected 400 for query: ${badQuery}`);
      }
    });

    it('handles GET /api/issues/:id with 200, 400 malformed ID, and 404 nonexistent', async () => {
      seedIssues();

      const okRes = await fetch(`${baseUrl}/api/issues/670000000000000000000011`, {
        headers: { Authorization: `Bearer ${tokens.devB}` },
      });
      assert.equal(okRes.status, 200);

      const badIdRes = await fetch(`${baseUrl}/api/issues/not-an-object-id`, {
        headers: { Authorization: `Bearer ${tokens.devB}` },
      });
      assert.equal(badIdRes.status, 400);

      const missingRes = await fetch(`${baseUrl}/api/issues/${new mongoose.Types.ObjectId()}`, {
        headers: { Authorization: `Bearer ${tokens.devB}` },
      });
      assert.equal(missingRes.status, 404);
    });
  });

  describe('PATCH /api/issues/:id, DELETE /api/issues/:id, and GET /api/users/developers', () => {
    it('rejects empty edits, status/assignment bypasses, and detects concurrent edits with 409', async () => {
      const issueId = new mongoose.Types.ObjectId();
      stores.IssueModel.seed({
        _id: issueId,
        issueId: 'FF-EEEE5555',
        title: 'Editable open issue',
        description: 'Original description before edits.',
        status: 'open',
        priority: 'medium',
        reporter: stores.devA._id,
        assignee: null,
        resolvedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Empty body & bypass attempts rejected with 400
      for (const badBody of [
        {},
        { status: 'resolved' },
        { assignee: String(stores.devA._id) },
        { reporter: String(stores.admin._id) },
        { issueId: 'FF-99999999' },
        { resolvedAt: new Date().toISOString() },
      ]) {
        const res = await fetch(`${baseUrl}/api/issues/${issueId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokens.admin}`,
          },
          body: JSON.stringify(badBody),
        });
        assert.equal(res.status, 400);
      }

      // Concurrent status change between findById and atomic findOneAndUpdate triggers HTTP 409
      const origFindById = stores.IssueModel.findById.bind(stores.IssueModel);
      let flippedOnce = false;
      const concurrentIssueService = createIssueService({
        IssueModel: {
          ...stores.IssueModel,
          findById(id) {
            const p = origFindById(id);
            if (!flippedOnce) {
              flippedOnce = true;
              const wrapped = p.then((doc) => {
                // Flip underlying stored issue to in_progress right after initial read
                stores.IssueModel.findOneAndUpdate({ _id: id }, { $set: { status: 'in_progress' } });
                return doc;
              });
              wrapped.populate = () => wrapped;
              wrapped.session = () => wrapped;
              return wrapped;
            }
            return p;
          },
        },
        UserModel: stores.UserModel,
        CommentModel: stores.CommentModel,
        ActivityLogModel: stores.ActivityLogModel,
        runTransactionFn: async (fn) => fn({ id: 'mock-session' }),
      });

      await assert.rejects(
        () =>
          concurrentIssueService.updateIssue({
            id: String(issueId),
            updates: { title: 'Concurrent edit title' },
            actor: { id: String(stores.devA._id), role: 'developer' },
          }),
        (err) => err.statusCode === 409,
      );

      // Admin delete nonexistent -> 404, existing -> 200
      const delMissing = await fetch(`${baseUrl}/api/issues/${new mongoose.Types.ObjectId()}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokens.admin}` },
      });
      assert.equal(delMissing.status, 404);

      const delOk = await fetch(`${baseUrl}/api/issues/${issueId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokens.admin}` },
      });
      assert.equal(delOk.status, 200);
    });

    it('returns paginated, searchable developer-only list without password hashes to admin only', async () => {
      const devListRes = await fetch(`${baseUrl}/api/users/developers?page=1&limit=1&search=charlie`, {
        headers: { Authorization: `Bearer ${tokens.admin}` },
      });
      const devListBody = await devListRes.json();

      assert.equal(devListRes.status, 200);
      assert.equal(devListBody.data.developers.length, 1);
      assert.equal(devListBody.data.developers[0].email, 'charlie.dev@example.com');
      assert.equal(devListBody.data.developers[0].role, 'developer');
      assert.equal('password' in devListBody.data.developers[0], false);
      assert.equal(devListBody.data.pagination.totalItems, 1);

      // Ensure admin user is never returned
      const allDevsRes = await fetch(`${baseUrl}/api/users/developers`, {
        headers: { Authorization: `Bearer ${tokens.admin}` },
      });
      const allDevsBody = await allDevsRes.json();
      assert.equal(allDevsBody.data.developers.every((u) => u.role === 'developer'), true);
      assert.equal(allDevsBody.data.developers.length, 2);

      // Non-admin rejected with 403
      const forbiddenRes = await fetch(`${baseUrl}/api/users/developers`, {
        headers: { Authorization: `Bearer ${tokens.devA}` },
      });
      assert.equal(forbiddenRes.status, 403);
    });
  });
});
