import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createCommentService } from '../src/services/comment.service.js';
import { createIssueService } from '../src/services/issue.service.js';
import { ApiError } from '../src/utils/ApiError.js';
import { runInTransaction } from '../src/utils/transaction.js';

describe('Transaction helper and service-layer rollback orchestration (mocked session scope)', () => {
  it('propagates session, always ends session, retries transient conflicts cleanly, and never falls back without transactions', async () => {
    await assert.rejects(
      () => runInTransaction(async () => 'x', { connection: null }),
      (err) => err instanceof ApiError && err.statusCode === 500,
    );
    await assert.rejects(
      () => runInTransaction(async () => 'x', { connection: { readyState: 0, startSession() {} } }),
      (err) => err instanceof ApiError && err.statusCode === 500,
    );

    let sessionEndedCount = 0;
    let attemptCount = 0;
    const mockSession = { id: 'tx-session-1' };
    const fakeConnection = {
      async startSession() {
        return {
          async withTransaction(cb) {
            attemptCount += 1;
            try {
              await cb();
            } catch (err) {
              if (err?.retryable) {
                attemptCount += 1;
                await cb();
              } else {
                throw err;
              }
            }
          },
          async endSession() {
            sessionEndedCount += 1;
          },
        };
      },
    };

    const result = await runInTransaction(
      async (session) => {
        assert.ok(session);
        if (attemptCount === 1) {
          const transient = new Error('WriteConflict');
          transient.retryable = true;
          throw transient;
        }
        return 'committed-on-attempt-2';
      },
      { connection: fakeConnection },
    );

    assert.equal(result, 'committed-on-attempt-2');
    assert.equal(attemptCount, 2);
    assert.equal(sessionEndedCount, 1);

    // Ensures session is closed even on failure
    await assert.rejects(
      () =>
        runInTransaction(
          async () => {
            throw new Error('Abort failure');
          },
          { connection: fakeConnection },
        ),
      /Abort failure/,
    );
    assert.equal(sessionEndedCount, 2);
  });

  it('aborts transactional state in memory and sends no duplicate writes when activity creation fails', async () => {
    const actor = { id: String(new mongoose.Types.ObjectId()), role: 'admin' };
    const issueId = new mongoose.Types.ObjectId();

    const committed = {
      issues: [{ _id: issueId, issueId: 'FF-AA11BB22', title: 'Original title', description: 'Original desc.', status: 'open', priority: 'medium', reporter: actor.id, assignee: null, resolvedAt: null, commentRevision: 0 }],
      comments: [],
      activities: [],
    };
    let working = null;

    const runMockAtomicTx = async (cb) => {
      working = {
        issues: committed.issues.map((i) => ({ ...i })),
        comments: committed.comments.map((c) => ({ ...c })),
        activities: committed.activities.map((a) => ({ ...a })),
      };
      const session = { id: 'rollback-test-session' };
      try {
        const res = await cb(session);
        committed.issues = working.issues;
        committed.comments = working.comments;
        committed.activities = working.activities;
        working = null;
        return res;
      } catch (err) {
        working = null;
        throw err;
      }
    };

    const makeQuery = (val) => {
      const p = Promise.resolve(val);
      p.populate = () => p;
      p.session = () => p;
      return p;
    };

    const txIssueModel = {
      findById(id, _proj, _opts) {
        assert.ok(working);
        const doc = working.issues.find((i) => String(i._id) === String(id)) ?? null;
        return makeQuery(doc ? { ...doc } : null);
      },
      findOneAndUpdate(cond, update, opts) {
        assert.equal(opts.session.id, 'rollback-test-session');
        const idx = working.issues.findIndex((i) => String(i._id) === String(cond._id));
        if (idx === -1) return makeQuery(null);
        working.issues[idx] = {
          ...working.issues[idx],
          ...(update.$set ?? {}),
          commentRevision: (working.issues[idx].commentRevision ?? 0) + (update?.$inc?.commentRevision ?? 0),
        };
        return makeQuery({ ...working.issues[idx] });
      },
      findOneAndDelete(cond, opts) {
        assert.equal(opts.session.id, 'rollback-test-session');
        const idx = working.issues.findIndex((i) => String(i._id) === String(cond._id));
        if (idx === -1) return Promise.resolve(null);
        const [removed] = working.issues.splice(idx, 1);
        return Promise.resolve(removed);
      },
    };

    const txCommentModel = {
      async create(docs, opts) {
        assert.equal(opts.session.id, 'rollback-test-session');
        const d = Array.isArray(docs) ? docs[0] : docs;
        const created = { _id: new mongoose.Types.ObjectId(), ...d, createdAt: new Date(), updatedAt: new Date() };
        working.comments.push(created);
        return Array.isArray(docs) ? [created] : created;
      },
      findById(id) {
        return makeQuery(working.comments.find((c) => String(c._id) === String(id)) ?? null);
      },
      async deleteMany(filter, opts) {
        assert.equal(opts.session.id, 'rollback-test-session');
        const before = working.comments.length;
        working.comments = working.comments.filter((c) => String(c.issue) !== String(filter.issue));
        return { deletedCount: before - working.comments.length };
      },
    };

    const failingActivityModel = {
      async create(_docs, opts) {
        assert.equal(opts.session.id, 'rollback-test-session');
        throw new Error('Injected ActivityLog write failure');
      },
    };

    const issueService = createIssueService({
      IssueModel: txIssueModel,
      CommentModel: txCommentModel,
      ActivityLogModel: failingActivityModel,
      runTransactionFn: runMockAtomicTx,
    });

    await assert.rejects(
      () => issueService.updateIssue({ id: String(issueId), updates: { title: 'Should rollback' }, actor }),
      /Injected ActivityLog write failure/,
    );
    assert.equal(committed.issues[0].title, 'Original title');
    assert.equal(committed.activities.length, 0);

    const commentService = createCommentService({
      IssueModel: txIssueModel,
      CommentModel: txCommentModel,
      ActivityLogModel: failingActivityModel,
      runTransactionFn: runMockAtomicTx,
    });

    await assert.rejects(
      () => commentService.addComment({ id: String(issueId), content: 'Should rollback comment', actor }),
      /Injected ActivityLog write failure/,
    );
    assert.equal(committed.comments.length, 0);
    assert.equal(committed.issues[0].commentRevision, 0);

    await assert.rejects(
      () => issueService.deleteIssue({ id: String(issueId), actor }),
      /Injected ActivityLog write failure/,
    );
    assert.equal(committed.issues.length, 1);
  });
});
