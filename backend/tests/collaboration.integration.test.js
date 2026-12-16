import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  connectDatabase,
  disconnectDatabase,
  getDatabaseStatus,
} from '../src/config/database.js';
import { loadEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { Comment } from '../src/models/Comment.js';
import { Issue } from '../src/models/Issue.js';
import { User } from '../src/models/User.js';
import { createActivityService } from '../src/services/activity.service.js';
import { createAuthService } from '../src/services/auth.service.js';
import { createCommentService } from '../src/services/comment.service.js';
import { createIssueService } from '../src/services/issue.service.js';

function buildUniqueEmail(prefix, runId) {
  return `fixflow.p5.${prefix}.${runId}@integration.test`;
}

function randomPassword() {
  return `Fx_${crypto.randomBytes(12).toString('base64url')}!1`;
}

describe('Phase 5 Live MongoDB Atlas Collaboration, Rollback & Concurrency Suite', () => {
  const runId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const createdUserIds = [];
  const createdIssueIds = [];
  const trackedIssueIds = [];
  let env;
  let conn;
  let server;
  let baseUrl;

  before(async () => {
    env = loadEnv();
    conn = await connectDatabase(env.MONGO_URI);
    await Promise.all([User.init(), Issue.init(), Comment.init(), ActivityLog.init()]);

    const app = createApp({
      env,
      rateLimitOptions: { limit: 1000, windowMs: 60_000 },
      registerRateLimitOptions: { limit: 100, windowMs: 60_000 },
      loginRateLimitOptions: { limit: 100, windowMs: 60_000 },
    });

    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    try {
      if (getDatabaseStatus().isConnected) {
        if (trackedIssueIds.length > 0) {
          await Comment.deleteMany({ issue: { $in: trackedIssueIds } });
          await ActivityLog.deleteMany({ issue: { $in: trackedIssueIds } });
        }
        if (createdIssueIds.length > 0) {
          await Issue.deleteMany({ _id: { $in: createdIssueIds } });
        }
        if (createdUserIds.length > 0) {
          await ActivityLog.deleteMany({ actor: { $in: createdUserIds } });
          await User.deleteMany({ _id: { $in: createdUserIds } });
        }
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

  it('verifies live collaboration lifecycle, dashboard stats, feeds, real rollback tests A/B/C, concurrency Test D, and cleanup on Atlas', async () => {
    // 1. Ping & transaction capability verification
    const ping = await conn.db.admin().command({ ping: 1 });
    assert.equal(ping.ok, 1);

    const hello = await conn.db.admin().command({ hello: 1 });
    assert.ok(hello.setName, 'MongoDB deployment must be a replica set for multi-document transactions');

    // Verify Comment and ActivityLog indexes exist
    const commentIdx = (await Comment.collection.indexes()).find(
      (i) => i.key && i.key.issue === 1 && i.key.createdAt === -1 && i.key._id === -1,
    );
    assert.ok(commentIdx);
    const activityIdx = (await ActivityLog.collection.indexes()).find(
      (i) => i.key && i.key.createdAt === -1 && i.key._id === -1,
    );
    assert.ok(activityIdx);

    // 2. Create temporary admin + dev1 + dev2
    const authService = createAuthService({ env });
    const adminPassword = randomPassword();
    const adminEmail = buildUniqueEmail('admin', runId);
    const adminCreated = await authService.createAdminAccount({
      name: 'P5 Integration Admin',
      email: adminEmail,
      password: adminPassword,
    });
    createdUserIds.push(adminCreated.user.id);

    const dev1Email = buildUniqueEmail('dev1', runId);
    const dev1Password = randomPassword();
    const dev1Reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'P5 Dev One', email: dev1Email, password: dev1Password }),
    });
    assert.equal(dev1Reg.status, 201);
    const dev1Data = (await dev1Reg.json()).data;
    createdUserIds.push(dev1Data.user.id);

    const dev2Email = buildUniqueEmail('dev2', runId);
    const dev2Password = randomPassword();
    const dev2Reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'P5 Dev Two', email: dev2Email, password: dev2Password }),
    });
    assert.equal(dev2Reg.status, 201);
    const dev2Data = (await dev2Reg.json()).data;
    createdUserIds.push(dev2Data.user.id);

    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = (await adminLogin.json()).data.token;
    const dev1Token = dev1Data.token;
    const dev2Token = dev2Data.token;

    // Baseline dashboard stats (shared DB tolerant)
    const baselineStatsRes = await fetch(`${baseUrl}/api/dashboard/stats`, {
      headers: { Authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(baselineStatsRes.status, 200);
    const baselineStats = (await baselineStatsRes.json()).data;

    // 3. Create temporary issue + verify issue_created activity
    const createRes = await fetch(`${baseUrl}/api/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
      body: JSON.stringify({
        title: `P5 Live Collab_${runId} Issue`,
        description: 'Live transactional comment, activity history, and dashboard test issue.',
        priority: 'medium',
      }),
    });
    assert.equal(createRes.status, 201);
    const issue = (await createRes.json()).data.issue;
    createdIssueIds.push(issue.id);
    trackedIssueIds.push(issue.id);
    const initialUpdatedAt = issue.updatedAt;

    // 4. Add comments as admin and dev1; verify Issue.updatedAt did NOT change & pagination works
    const c1Res = await fetch(`${baseUrl}/api/issues/${issue.id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ content: 'Admin initial triage comment.' }),
    });
    assert.equal(c1Res.status, 201);

    const c2Res = await fetch(`${baseUrl}/api/issues/${issue.id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
      body: JSON.stringify({ content: 'Developer follow-up reproduction comment.' }),
    });
    assert.equal(c2Res.status, 201);
    const c2 = (await c2Res.json()).data.comment;
    assert.equal(c2.author.id, dev1Data.user.id);
    assert.equal('password' in c2.author, false);

    const afterCommentIssue = await Issue.findById(issue.id);
    assert.equal(afterCommentIssue.updatedAt.toISOString(), initialUpdatedAt);

    const commentsPage1 = await fetch(`${baseUrl}/api/issues/${issue.id}/comments?page=1&limit=1`, {
      headers: { Authorization: `Bearer ${dev2Token}` },
    });
    const commentsPage1Body = await commentsPage1.json();
    assert.equal(commentsPage1.status, 200);
    assert.equal(commentsPage1Body.data.comments[0].content, 'Developer follow-up reproduction comment.');
    assert.equal(commentsPage1Body.data.pagination.totalItems, 2);

    // 5. Assign -> Reassign -> Update priority & details -> Start -> Resolve -> Admin Reopen -> No-ops & failures
    await fetch(`${baseUrl}/api/issues/${issue.id}/assign`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ assigneeId: dev1Data.user.id }),
    });
    await fetch(`${baseUrl}/api/issues/${issue.id}/assign`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ assigneeId: dev2Data.user.id }),
    });
    await fetch(`${baseUrl}/api/issues/${issue.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ title: `P5 Live Collab_${runId} Updated`, priority: 'critical' }),
    });
    // Failed op: dev1 cannot update another assignee's status -> 403
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${issue.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
          body: JSON.stringify({ status: 'in_progress' }),
        })
      ).status,
      403,
    );
    await fetch(`${baseUrl}/api/issues/${issue.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev2Token}` },
      body: JSON.stringify({ status: 'in_progress' }),
    });
    // Repeat in_progress -> no-op
    await fetch(`${baseUrl}/api/issues/${issue.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev2Token}` },
      body: JSON.stringify({ status: 'in_progress' }),
    });
    await fetch(`${baseUrl}/api/issues/${issue.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev2Token}` },
      body: JSON.stringify({ status: 'resolved' }),
    });
    await fetch(`${baseUrl}/api/issues/${issue.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'open' }),
    });

    // 6. Retrieve issue activity history & verify actions + user summaries
    const actRes = await fetch(`${baseUrl}/api/issues/${issue.id}/activity?page=1&limit=20`, {
      headers: { Authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(actRes.status, 200);
    const actBody = await actRes.json();
    assert.deepEqual(
      actBody.data.activities.map((a) => a.action),
      [
        'issue_reopened',
        'status_changed',
        'status_changed',
        'priority_changed',
        'issue_updated',
        'issue_reassigned',
        'issue_assigned',
        'comment_added',
        'comment_added',
        'issue_created',
      ],
    );

    // 7. Verify dashboard stats (overview delta + personal split between dev1 vs dev2)
    const dev1Stats = (
      await (
        await fetch(`${baseUrl}/api/dashboard/stats`, {
          headers: { Authorization: `Bearer ${dev1Token}` },
        })
      ).json()
    ).data;
    const dev2Stats = (
      await (
        await fetch(`${baseUrl}/api/dashboard/stats`, {
          headers: { Authorization: `Bearer ${dev2Token}` },
        })
      ).json()
    ).data;

    assert.equal(dev1Stats.overview.totalIssues, baselineStats.overview.totalIssues + 1);
    assert.equal(dev1Stats.overview.openIssues, baselineStats.overview.openIssues + 1);
    assert.equal(dev1Stats.priorityDistribution.critical, baselineStats.priorityDistribution.critical + 1);
    assert.equal(dev1Stats.personal.reportedByMe, 1);
    assert.equal(dev1Stats.personal.assignedToMe, 0);
    assert.equal(dev2Stats.personal.reportedByMe, 0);
    assert.equal(dev2Stats.personal.assignedToMe, 1);
    assert.equal(dev2Stats.personal.activeAssignedToMe, 1);

    // =========================================================================
    // MANDATORY REAL MONGODB TRANSACTION ROLLBACK TESTS (Section 27: Tests A–C)
    // =========================================================================

    // Test A — Real Issue mutation rollback when ActivityLog creation fails
    const failingActivityService = createActivityService({
      beforeRecordActivityFn: async () => {
        throw new Error('Injected Atlas TX Failure Test A');
      },
    });
    const rollbackIssueServiceA = createIssueService({ activityService: failingActivityService });
    const activityCountBeforeA = await ActivityLog.countDocuments({ issue: issue.id });

    await assert.rejects(
      () =>
        rollbackIssueServiceA.updateIssue({
          id: issue.id,
          updates: { title: 'Title that must rollback completely' },
          actor: { id: adminCreated.user.id, role: 'admin' },
        }),
      /Injected Atlas TX Failure Test A/,
    );
    const issueAfterRollbackA = await Issue.findById(issue.id);
    assert.equal(issueAfterRollbackA.title, `P5 Live Collab_${runId} Updated`);
    assert.equal(await ActivityLog.countDocuments({ issue: issue.id }), activityCountBeforeA);

    // Test B — Real Comment rollback after comment write before activity write commits
    const rollbackCommentServiceB = createCommentService({
      afterCommentWriteFn: async () => {
        throw new Error('Injected Atlas TX Failure Test B');
      },
    });
    const commentsBeforeB = await Comment.countDocuments({ issue: issue.id });

    await assert.rejects(
      () =>
        rollbackCommentServiceB.addComment({
          id: issue.id,
          content: 'Comment that must rollback on Atlas',
          actor: { id: dev1Data.user.id, role: 'developer' },
        }),
      /Injected Atlas TX Failure Test B/,
    );
    assert.equal(await Comment.countDocuments({ issue: issue.id }), commentsBeforeB);
    assert.equal(await ActivityLog.countDocuments({ issue: issue.id }), activityCountBeforeA);

    // Test C — Real Deletion rollback when deletion cleanup fails mid-transaction
    const rollbackIssueServiceC = createIssueService({
      afterDeleteWriteFn: async () => {
        throw new Error('Injected Atlas TX Failure Test C');
      },
    });

    await assert.rejects(
      () => rollbackIssueServiceC.deleteIssue({ id: issue.id, actor: { id: adminCreated.user.id, role: 'admin' } }),
      /Injected Atlas TX Failure Test C/,
    );
    assert.ok(await Issue.findById(issue.id), 'Issue must remain intact after rollback');
    assert.equal(await Comment.countDocuments({ issue: issue.id }), commentsBeforeB);
    assert.equal(
      await ActivityLog.countDocuments({ issue: issue.id, action: 'issue_deleted' }),
      0,
    );

    // =========================================================================
    // MANDATORY REAL DELETE & VISIBILITY + CONCURRENCY TEST D
    // =========================================================================

    // Delete issue via HTTP API -> verify issue & comments removed, activity retained, 404 on /activity, feed visibility
    const delIssueRes = await fetch(`${baseUrl}/api/issues/${issue.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delIssueRes.status, 200);
    createdIssueIds.splice(createdIssueIds.indexOf(issue.id), 1);

    assert.equal(await Issue.findById(issue.id), null);
    assert.equal(await Comment.countDocuments({ issue: issue.id }), 0);
    assert.equal(await ActivityLog.countDocuments({ issue: issue.id }), activityCountBeforeA + 1);
    assert.equal(
      await ActivityLog.countDocuments({ issue: issue.id, action: 'issue_deleted' }),
      1,
    );

    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${issue.id}/activity`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ).status,
      404,
    );

    // Admin recent activity feed includes minimal issue_deleted event; developer feed excludes deleted issue completely
    const adminRecent = (
      await (
        await fetch(`${baseUrl}/api/dashboard/activity?limit=20`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ).json()
    ).data.activities;
    const adminDeletedEvent = adminRecent.find(
      (a) => a.issueId === issue.issueId && a.action === 'issue_deleted',
    );
    assert.ok(adminDeletedEvent);
    assert.equal(adminDeletedEvent.issueDeleted, true);
    assert.equal(adminDeletedEvent.issueTitle, null);
    assert.deepEqual(adminDeletedEvent.changes, []);

    const devRecent = (
      await (
        await fetch(`${baseUrl}/api/dashboard/activity?limit=50`, {
          headers: { Authorization: `Bearer ${dev1Token}` },
        })
      ).json()
    ).data.activities;
    assert.equal(
      devRecent.some((a) => a.issueId === issue.issueId),
      false,
    );

    // Test D — Concurrent comment creation vs administrator deletion (run over 3 fresh issues to guarantee overlap)
    const liveIssueService = createIssueService();
    const liveCommentService = createCommentService();

    for (let round = 0; round < 3; round += 1) {
      const raceIssue = await liveIssueService.createIssue({
        title: `P5 RaceTest_${runId} #${round}`,
        description: 'Concurrent comment creation versus issue deletion consistency check.',
        priority: 'medium',
        actor: { id: adminCreated.user.id, role: 'admin' },
      });
      createdIssueIds.push(raceIssue.id);
      trackedIssueIds.push(raceIssue.id);

      const [commentOutcome, deleteOutcome] = await Promise.allSettled([
        liveCommentService.addComment({
          id: raceIssue.id,
          content: `Concurrent comment round ${round}`,
          actor: { id: dev1Data.user.id, role: 'developer' },
        }),
        liveIssueService.deleteIssue({
          id: raceIssue.id,
          actor: { id: adminCreated.user.id, role: 'admin' },
        }),
      ]);

      // Delete must succeed; comment either succeeded cleanly before delete (and was cleaned up!) or threw 404/WriteConflict cleanly
      assert.equal(deleteOutcome.status, 'fulfilled');
      createdIssueIds.splice(createdIssueIds.indexOf(raceIssue.id), 1);
      if (commentOutcome.status === 'rejected') {
        assert.ok(
          commentOutcome.reason.statusCode === 404 || commentOutcome.reason.code === 112,
          `Unexpected comment race error: ${commentOutcome.reason?.message}`,
        );
      }

      // Crucial invariant: ZERO orphan comments referencing deleted issue; issue_deleted retained
      assert.equal(await Issue.findById(raceIssue.id), null);
      assert.equal(await Comment.countDocuments({ issue: raceIssue.id }), 0);
      assert.equal(
        await ActivityLog.countDocuments({ issue: raceIssue.id, action: 'issue_deleted' }),
        1,
      );
    }

    // Explicit teardown cleanup & verification
    await Comment.deleteMany({ issue: { $in: trackedIssueIds } });
    await ActivityLog.deleteMany({ issue: { $in: trackedIssueIds } });
    await ActivityLog.deleteMany({ actor: { $in: createdUserIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });

    assert.equal(await Comment.countDocuments({ issue: { $in: trackedIssueIds } }), 0);
    assert.equal(await ActivityLog.countDocuments({ issue: { $in: trackedIssueIds } }), 0);
    assert.equal(await User.countDocuments({ _id: { $in: createdUserIds } }), 0);
    trackedIssueIds.length = 0;
    createdUserIds.length = 0;
  });
});
