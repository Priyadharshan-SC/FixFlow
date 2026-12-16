import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  connectDatabase,
  disconnectDatabase,
  getDatabaseStatus,
} from '../src/config/database.js';
import { loadEnv } from '../src/config/env.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { Comment } from '../src/models/Comment.js';
import { Issue } from '../src/models/Issue.js';
import { User } from '../src/models/User.js';
import { createAuthService } from '../src/services/auth.service.js';
import { createApp } from '../src/app.js';

function buildUniqueEmail(prefix, runId) {
  return `fixflow.p4.${prefix}.${runId}@integration.test`;
}

function randomPassword() {
  return `Fx_${crypto.randomBytes(12).toString('base64url')}!1`;
}

describe('Phase 4 Live MongoDB Atlas Issue Integration Suite', () => {
  const runId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const createdUserIds = [];
  const createdIssueIds = [];
  const trackedIssueIdsForCleanup = [];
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
        if (trackedIssueIdsForCleanup.length > 0) {
          await Comment.deleteMany({ issue: { $in: trackedIssueIdsForCleanup } });
          await ActivityLog.deleteMany({ issue: { $in: trackedIssueIdsForCleanup } });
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

  it('verifies ping, indexes, issue CRUD, assignment, workflow, search/filter/sort/pagination, and cleanup on Atlas', async () => {
    // 1. Database ping
    const ping = await conn.db.admin().command({ ping: 1 });
    assert.equal(ping.ok, 1);

    // 2. Verify User and Issue indexes exist
    const issueIndexes = await Issue.collection.indexes();
    const issueIdIdx = issueIndexes.find((idx) => idx.key && idx.key.issueId === 1);
    assert.ok(issueIdIdx);
    assert.equal(issueIdIdx.unique, true);

    // 3. Create temporary admin + two temporary developers
    const authService = createAuthService({ env });
    const adminEmail = buildUniqueEmail('admin', runId);
    const adminPassword = randomPassword();
    const adminRes = await authService.createAdminAccount({
      name: 'P4 Integration Admin',
      email: adminEmail,
      password: adminPassword,
    });
    createdUserIds.push(adminRes.user.id);

    const dev1Email = buildUniqueEmail('dev1', runId);
    const dev1Password = randomPassword();
    const dev1Reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'P4 Dev One', email: dev1Email, password: dev1Password }),
    });
    assert.equal(dev1Reg.status, 201);
    const dev1Data = (await dev1Reg.json()).data;
    createdUserIds.push(dev1Data.user.id);

    const dev2Email = buildUniqueEmail('dev2', runId);
    const dev2Password = randomPassword();
    const dev2Reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'P4 Dev Two', email: dev2Email, password: dev2Password }),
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

    // 4. Create issue as dev1 (default priority/status/assignee check) + extra issue for priority sort
    const createRes1 = await fetch(`${baseUrl}/api/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
      body: JSON.stringify({
        title: `P4 Live SearchTag_${runId} Login Bug`,
        description: 'Live MongoDB Atlas persistence check for issue creation.',
      }),
    });
    assert.equal(createRes1.status, 201);
    const issue1 = (await createRes1.json()).data.issue;
    createdIssueIds.push(issue1.id);
    trackedIssueIdsForCleanup.push(issue1.id);
    assert.equal(issue1.status, 'open');
    assert.equal(issue1.priority, 'medium');
    assert.equal(issue1.assignee, null);
    assert.match(issue1.issueId, /^FF-[0-9A-F]{8}$/);

    const createRes2 = await fetch(`${baseUrl}/api/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev2Token}` },
      body: JSON.stringify({
        title: `P4 Live SearchTag_${runId} Critical Crash`,
        description: 'Critical priority sorting verification issue.',
        priority: 'critical',
      }),
    });
    assert.equal(createRes2.status, 201);
    const issue2 = (await createRes2.json()).data.issue;
    createdIssueIds.push(issue2.id);
    trackedIssueIdsForCleanup.push(issue2.id);

    // 5. Verify actual MongoDB persistence
    const dbDoc = await Issue.findById(issue1.id);
    assert.ok(dbDoc);
    assert.equal(dbDoc.issueId, issue1.issueId);

    // 6. Retrieve individual issue
    const getOne = await fetch(`${baseUrl}/api/issues/${issue1.id}`, {
      headers: { Authorization: `Bearer ${dev2Token}` },
    });
    assert.equal(getOne.status, 200);
    assert.equal((await getOne.json()).data.issue.issueId, issue1.issueId);

    // 7. Search, filter, pagination, and business priority sorting against Atlas aggregation
    const listRes = await fetch(
      `${baseUrl}/api/issues?search=${encodeURIComponent(`SearchTag_${runId}`)}&sortBy=priority&sortOrder=desc&page=1&limit=10`,
      { headers: { Authorization: `Bearer ${dev1Token}` } },
    );
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.data.issues.length, 2);
    assert.equal(listBody.data.issues[0].priority, 'critical');
    assert.equal(listBody.data.issues[1].priority, 'medium');
    assert.equal(listBody.data.pagination.totalItems, 2);

    // 8. Developer directory access (admin allowed, developer rejected)
    const dirDevRes = await fetch(`${baseUrl}/api/users/developers`, {
      headers: { Authorization: `Bearer ${dev1Token}` },
    });
    assert.equal(dirDevRes.status, 403);

    const dirAdminRes = await fetch(
      `${baseUrl}/api/users/developers?search=${encodeURIComponent(dev1Email)}`,
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    assert.equal(dirAdminRes.status, 200);
    const dirAdminBody = await dirAdminRes.json();
    assert.equal(dirAdminBody.data.developers.length, 1);
    assert.equal(dirAdminBody.data.developers[0].id, dev1Data.user.id);
    assert.equal('password' in dirAdminBody.data.developers[0], false);

    // 9. Assignment: developer rejected (403), admin assigns dev1 (200)
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${issue1.id}/assign`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
          body: JSON.stringify({ assigneeId: dev1Data.user.id }),
        })
      ).status,
      403,
    );

    const assignRes = await fetch(`${baseUrl}/api/issues/${issue1.id}/assign`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ assigneeId: dev1Data.user.id }),
    });
    assert.equal(assignRes.status, 200);
    assert.equal((await assignRes.json()).data.issue.assignee.id, dev1Data.user.id);

    // 10. Status workflow & authorization on Atlas
    // Unrelated dev2 rejected (403)
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${issue1.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev2Token}` },
          body: JSON.stringify({ status: 'in_progress' }),
        })
      ).status,
      403,
    );

    // Invalid direct open -> resolved rejected (409)
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${issue1.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
          body: JSON.stringify({ status: 'resolved' }),
        })
      ).status,
      409,
    );

    // Assigned dev1 moves open -> in_progress -> resolved
    const startRes = await fetch(`${baseUrl}/api/issues/${issue1.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
      body: JSON.stringify({ status: 'in_progress' }),
    });
    assert.equal(startRes.status, 200);

    const resolveRes = await fetch(`${baseUrl}/api/issues/${issue1.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
      body: JSON.stringify({ status: 'resolved' }),
    });
    assert.equal(resolveRes.status, 200);
    const resolvedBody = await resolveRes.json();
    assert.equal(resolvedBody.data.issue.status, 'resolved');
    assert.ok(resolvedBody.data.issue.resolvedAt);

    // Developer cannot reopen resolved (403); admin can reopen (200) and clears resolvedAt
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${issue1.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
          body: JSON.stringify({ status: 'open' }),
        })
      ).status,
      403,
    );

    const reopenRes = await fetch(`${baseUrl}/api/issues/${issue1.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'open' }),
    });
    assert.equal(reopenRes.status, 200);
    const reopenedBody = await reopenRes.json();
    assert.equal(reopenedBody.data.issue.status, 'open');
    assert.equal(reopenedBody.data.issue.resolvedAt, null);
    assert.equal(reopenedBody.data.issue.assignee.id, dev1Data.user.id);

    // 11. Allowed & forbidden issue edits
    const devEditOwn = await fetch(`${baseUrl}/api/issues/${issue1.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev1Token}` },
      body: JSON.stringify({ title: `P4 Live SearchTag_${runId} Updated Title` }),
    });
    assert.equal(devEditOwn.status, 200);

    const devEditOther = await fetch(`${baseUrl}/api/issues/${issue1.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dev2Token}` },
      body: JSON.stringify({ title: 'Unauthorized update' }),
    });
    assert.equal(devEditOther.status, 403);

    // 12. Deletion: developer rejected (403), admin deletes issues (200) and confirms removal
    assert.equal(
      (
        await fetch(`${baseUrl}/api/issues/${issue1.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${dev1Token}` },
        })
      ).status,
      403,
    );

    for (const id of createdIssueIds) {
      const delRes = await fetch(`${baseUrl}/api/issues/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(delRes.status, 200);
    }
    assert.equal(await Issue.countDocuments({ _id: { $in: createdIssueIds } }), 0);
    createdIssueIds.length = 0;

    // 13. Clean up retained Phase 5 activity events and temporary users explicitly
    const delActivities = await ActivityLog.deleteMany({
      issue: { $in: trackedIssueIdsForCleanup },
    });
    assert.ok(delActivities.deletedCount >= 0);
    assert.equal(
      await ActivityLog.countDocuments({ issue: { $in: trackedIssueIdsForCleanup } }),
      0,
    );
    trackedIssueIdsForCleanup.length = 0;

    const delUsers = await User.deleteMany({ _id: { $in: createdUserIds } });
    assert.equal(delUsers.deletedCount, 3);
    assert.equal(await User.countDocuments({ _id: { $in: createdUserIds } }), 0);
    createdUserIds.length = 0;
  });
});
