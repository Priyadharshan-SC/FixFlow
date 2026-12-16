import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { validateStatusTransition } from '../src/constants/issue.constants.js';
import { createIssueService } from '../src/services/issue.service.js';

function createWorkflowHarness() {
  const dev1 = { _id: new mongoose.Types.ObjectId(), name: 'Dev One', role: 'developer' };
  const dev2 = { _id: new mongoose.Types.ObjectId(), name: 'Dev Two', role: 'developer' };
  const admin = { _id: new mongoose.Types.ObjectId(), name: 'Admin User', role: 'admin' };
  const users = [dev1, dev2, admin];

  let issueRecord = {
    _id: new mongoose.Types.ObjectId(),
    issueId: 'FF-11223344',
    title: 'Workflow test issue',
    description: 'Detailed description for status and assignment workflow tests.',
    status: 'open',
    priority: 'medium',
    reporter: dev1._id,
    assignee: null,
    resolvedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  let interceptBeforeAtomicUpdate = null;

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

  const makeQuery = (result) => {
    const p = Promise.resolve(result);
    p.select = () => p;
    p.populate = () => p;
    p.session = () => p;
    return p;
  };

  const UserModel = {
    findById(id) {
      const u = users.find((item) => String(item._id) === String(id)) ?? null;
      return makeQuery(u ? { ...u } : null);
    },
  };

  const CommentModel = {
    async deleteMany() {
      return { deletedCount: 0 };
    },
  };

  const activities = [];
  const ActivityLogModel = {
    async create(docs) {
      const list = Array.isArray(docs) ? docs : [docs];
      const saved = list.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d, createdAt: new Date() }));
      activities.push(...saved);
      return Array.isArray(docs) ? saved : saved[0];
    },
  };

  const matchesCondition = (doc, cond) => {
    for (const [key, expected] of Object.entries(cond)) {
      if (expected && typeof expected === 'object' && '$ne' in expected) {
        if (doc[key] == expected.$ne) return false;
      } else if (expected && typeof expected === 'object' && '$in' in expected) {
        if (!expected.$in.includes(doc[key])) return false;
      } else if (String(doc[key]) !== String(expected)) {
        return false;
      }
    }
    return true;
  };

  const IssueModel = {
    findById(id) {
      const match = String(issueRecord._id) === String(id) ? populateDoc(issueRecord) : null;
      return makeQuery(match);
    },
    findOneAndUpdate(condition, update) {
      if (interceptBeforeAtomicUpdate) {
        const fn = interceptBeforeAtomicUpdate;
        interceptBeforeAtomicUpdate = null;
        fn(issueRecord);
      }
      if (!matchesCondition(issueRecord, condition)) {
        return makeQuery(null);
      }
      issueRecord = {
        ...issueRecord,
        ...(update.$set ?? {}),
        updatedAt: new Date(),
      };
      return makeQuery(populateDoc(issueRecord));
    },
    findOneAndDelete(condition) {
      if (!matchesCondition(issueRecord, condition)) {
        return makeQuery(null);
      }
      return makeQuery({ ...issueRecord });
    },
  };

  const service = createIssueService({
    IssueModel,
    UserModel,
    CommentModel,
    ActivityLogModel,
    runTransactionFn: async (fn) => fn({ id: 'mock-session' }),
  });

  return {
    service,
    activities,
    ids: {
      issueId: String(issueRecord._id),
      dev1: { id: String(dev1._id), role: 'developer' },
      dev2: { id: String(dev2._id), role: 'developer' },
      admin: { id: String(admin._id), role: 'admin' },
    },
    getIssueRecord: () => issueRecord,
    setIssueState: (patch) => {
      issueRecord = { ...issueRecord, ...patch };
    },
    setInterceptBeforeAtomicUpdate: (fn) => {
      interceptBeforeAtomicUpdate = fn;
    },
  };
}

describe('Status workflow validation and concurrency safety', () => {
  it('enforces allowed transitions and rejects invalid shortcuts cleanly', () => {
    const assigneeId = new mongoose.Types.ObjectId();
    const otherDevId = new mongoose.Types.ObjectId();

    assert.deepEqual(
      validateStatusTransition({
        currentStatus: 'open',
        nextStatus: 'in_progress',
        actorRole: 'developer',
        actorId: assigneeId,
        assigneeId,
      }),
      { noOp: false },
    );

    assert.deepEqual(
      validateStatusTransition({
        currentStatus: 'in_progress',
        nextStatus: 'resolved',
        actorRole: 'developer',
        actorId: assigneeId,
        assigneeId,
      }),
      { noOp: false },
    );

    assert.deepEqual(
      validateStatusTransition({
        currentStatus: 'resolved',
        nextStatus: 'open',
        actorRole: 'admin',
        actorId: new mongoose.Types.ObjectId(),
        assigneeId,
      }),
      { noOp: false },
    );

    // Repeating same status is a no-op for authorized actors
    assert.deepEqual(
      validateStatusTransition({
        currentStatus: 'in_progress',
        nextStatus: 'in_progress',
        actorRole: 'developer',
        actorId: assigneeId,
        assigneeId,
      }),
      { noOp: true },
    );

    // Invalid shortcuts
    for (const [from, to] of [
      ['open', 'resolved'],
      ['resolved', 'in_progress'],
      ['in_progress', 'open'],
    ]) {
      assert.throws(
        () =>
          validateStatusTransition({
            currentStatus: from,
            nextStatus: to,
            actorRole: 'admin',
            actorId: new mongoose.Types.ObjectId(),
            assigneeId,
          }),
        (err) => err.statusCode === 409,
      );
    }

    // Developer cannot reopen resolved or update another dev's issue
    assert.throws(
      () =>
        validateStatusTransition({
          currentStatus: 'resolved',
          nextStatus: 'open',
          actorRole: 'developer',
          actorId: assigneeId,
          assigneeId,
        }),
      (err) => err.statusCode === 403,
    );

    assert.throws(
      () =>
        validateStatusTransition({
          currentStatus: 'open',
          nextStatus: 'in_progress',
          actorRole: 'developer',
          actorId: otherDevId,
          assigneeId,
        }),
      (err) => err.statusCode === 403,
    );

    // Unassigned issue cannot start work
    assert.throws(
      () =>
        validateStatusTransition({
          currentStatus: 'open',
          nextStatus: 'in_progress',
          actorRole: 'admin',
          actorId: new mongoose.Types.ObjectId(),
          assigneeId: null,
        }),
      (err) => err.statusCode === 409,
    );
  });

  it('maintains resolvedAt and retains assignee across open -> in_progress -> resolved -> open', async () => {
    const h = createWorkflowHarness();

    await assert.rejects(
      () =>
        h.service.updateIssueStatus({
          id: h.ids.issueId,
          status: 'in_progress',
          actor: h.ids.admin,
        }),
      (err) => err.statusCode === 409,
    );

    const assigned = await h.service.assignIssue({
      id: h.ids.issueId,
      assigneeId: h.ids.dev1.id,
      actor: h.ids.admin,
    });
    assert.equal(assigned.status, 'open');
    assert.equal(assigned.assignee.id, h.ids.dev1.id);

    const inProgress = await h.service.updateIssueStatus({
      id: h.ids.issueId,
      status: 'in_progress',
      actor: h.ids.dev1,
    });
    assert.equal(inProgress.status, 'in_progress');
    assert.equal(inProgress.resolvedAt, null);

    // Unrelated developer cannot move in_progress -> resolved
    await assert.rejects(
      () =>
        h.service.updateIssueStatus({
          id: h.ids.issueId,
          status: 'resolved',
          actor: h.ids.dev2,
        }),
      (err) => err.statusCode === 403,
    );

    const resolved = await h.service.updateIssueStatus({
      id: h.ids.issueId,
      status: 'resolved',
      actor: h.ids.dev1,
    });
    assert.equal(resolved.status, 'resolved');
    assert.ok(resolved.resolvedAt instanceof Date);

    // Developer cannot reopen
    await assert.rejects(
      () =>
        h.service.updateIssueStatus({
          id: h.ids.issueId,
          status: 'open',
          actor: h.ids.dev1,
        }),
      (err) => err.statusCode === 403,
    );

    // Admin reopens: resolvedAt cleared, assignee retained
    const reopened = await h.service.updateIssueStatus({
      id: h.ids.issueId,
      status: 'open',
      actor: h.ids.admin,
    });
    assert.equal(reopened.status, 'open');
    assert.equal(reopened.resolvedAt, null);
    assert.equal(reopened.assignee.id, h.ids.dev1.id);
  });

  it('rejects concurrent transition conflict with HTTP 409', async () => {
    const h = createWorkflowHarness();
    h.setIssueState({ assignee: new mongoose.Types.ObjectId(h.ids.dev1.id), status: 'open' });

    h.setInterceptBeforeAtomicUpdate((record) => {
      // Simulate another request assigning/moving status between read and conditional update
      record.status = 'in_progress';
    });

    await assert.rejects(
      () =>
        h.service.updateIssueStatus({
          id: h.ids.issueId,
          status: 'in_progress',
          actor: h.ids.dev1,
        }),
      (err) => err.statusCode === 409,
    );
  });

  it('enforces assignment business rules across open, in_progress, and resolved issues', async () => {
    const h = createWorkflowHarness();

    // Reject assigning an admin account
    await assert.rejects(
      () =>
        h.service.assignIssue({
          id: h.ids.issueId,
          assigneeId: h.ids.admin.id,
          actor: h.ids.admin,
        }),
      (err) => err.statusCode === 400,
    );

    // Reject nonexistent assignee
    await assert.rejects(
      () =>
        h.service.assignIssue({
          id: h.ids.issueId,
          assigneeId: new mongoose.Types.ObjectId().toString(),
          actor: h.ids.admin,
        }),
      (err) => err.statusCode === 404,
    );

    // Assign & unassign while open
    await h.service.assignIssue({
      id: h.ids.issueId,
      assigneeId: h.ids.dev1.id,
      actor: h.ids.admin,
    });
    // Repeated assignment is a harmless no-op
    const repeated = await h.service.assignIssue({
      id: h.ids.issueId,
      assigneeId: h.ids.dev1.id,
      actor: h.ids.admin,
    });
    assert.equal(repeated.assignee.id, h.ids.dev1.id);

    const unassigned = await h.service.assignIssue({
      id: h.ids.issueId,
      assigneeId: null,
      actor: h.ids.admin,
    });
    assert.equal(unassigned.assignee, null);

    // In-progress can be reassigned to another developer, but cannot be unassigned
    h.setIssueState({ status: 'in_progress', assignee: new mongoose.Types.ObjectId(h.ids.dev1.id) });
    const reassigned = await h.service.assignIssue({
      id: h.ids.issueId,
      assigneeId: h.ids.dev2.id,
      actor: h.ids.admin,
    });
    assert.equal(reassigned.assignee.id, h.ids.dev2.id);

    await assert.rejects(
      () =>
        h.service.assignIssue({
          id: h.ids.issueId,
          assigneeId: null,
          actor: h.ids.admin,
        }),
      (err) => err.statusCode === 409,
    );

    // Resolved issues cannot be reassigned
    h.setIssueState({ status: 'resolved' });
    await assert.rejects(
      () =>
        h.service.assignIssue({
          id: h.ids.issueId,
          assigneeId: h.ids.dev1.id,
          actor: h.ids.admin,
        }),
      (err) => err.statusCode === 409,
    );
  });
});
