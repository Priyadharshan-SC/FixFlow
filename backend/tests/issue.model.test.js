import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Issue, formatPublicIssue } from '../src/models/Issue.js';
import { ISSUE_ID_REGEX, generateIssueId } from '../src/utils/issueId.js';

describe('Issue model schema, issueId generation, and indexes', () => {
  it('generates unique cryptographically random FF-XXXXXXXX identifiers', () => {
    const generated = new Set();
    for (let i = 0; i < 50; i += 1) {
      const id = generateIssueId();
      assert.match(id, ISSUE_ID_REGEX);
      generated.add(id);
    }
    assert.equal(generated.size, 50);
  });

  it('validates a complete issue with expected defaults and trims title/description', async () => {
    const reporterId = new mongoose.Types.ObjectId();
    const issue = new Issue({
      issueId: generateIssueId(),
      title: '  Login endpoint returns 500  ',
      description: '  Detailed bug description explaining the error trace.  ',
      reporter: reporterId,
    });

    await issue.validate();

    assert.equal(issue.title, 'Login endpoint returns 500');
    assert.equal(issue.description, 'Detailed bug description explaining the error trace.');
    assert.equal(issue.status, 'open');
    assert.equal(issue.priority, 'medium');
    assert.equal(issue.assignee, null);
    assert.equal(issue.resolvedAt, null);
    assert.equal(String(issue.reporter), String(reporterId));
  });

  it('requires title, description, issueId, and reporter and enforces length limits', async () => {
    const empty = new Issue({});
    await assert.rejects(() => empty.validate(), (err) => {
      assert.equal(err.name, 'ValidationError');
      assert.ok(err.errors.issueId);
      assert.ok(err.errors.title);
      assert.ok(err.errors.description);
      assert.ok(err.errors.reporter);
      return true;
    });

    const tooShort = new Issue({
      issueId: generateIssueId(),
      title: 'Bug',
      description: 'Too short',
      reporter: new mongoose.Types.ObjectId(),
    });
    await assert.rejects(() => tooShort.validate(), (err) => {
      assert.ok(err.errors.title);
      assert.ok(err.errors.description);
      return true;
    });

    const tooLong = new Issue({
      issueId: generateIssueId(),
      title: 'T'.repeat(151),
      description: 'D'.repeat(5001),
      reporter: new mongoose.Types.ObjectId(),
    });
    await assert.rejects(() => tooLong.validate(), (err) => {
      assert.ok(err.errors.title);
      assert.ok(err.errors.description);
      return true;
    });
  });

  it('rejects invalid status and priority enum values', async () => {
    const invalidEnums = new Issue({
      issueId: generateIssueId(),
      title: 'Valid issue title',
      description: 'Valid issue description of sufficient length.',
      reporter: new mongoose.Types.ObjectId(),
      status: 'closed',
      priority: 'urgent',
    });

    await assert.rejects(() => invalidEnums.validate(), (err) => {
      assert.ok(err.errors.status);
      assert.ok(err.errors.priority);
      return true;
    });
  });

  it('marks issueId and reporter immutable, enables timestamps, and defines expected indexes', () => {
    assert.equal(Issue.schema.path('issueId').options.immutable, true);
    assert.equal(Issue.schema.path('issueId').options.unique, true);
    assert.equal(Issue.schema.path('reporter').options.immutable, true);
    assert.equal(Issue.schema.options.timestamps, true);

    const doc = new Issue({
      issueId: 'FF-A83D91C2',
      title: 'Valid issue title',
      description: 'Valid issue description of sufficient length.',
      reporter: new mongoose.Types.ObjectId(),
    });
    // Mongoose enforces immutable fields once a document is persisted (isNew = false)
    doc.isNew = false;
    const originalReporter = doc.reporter;
    doc.issueId = 'FF-00000000';
    doc.reporter = new mongoose.Types.ObjectId();
    assert.equal(doc.issueId, 'FF-A83D91C2');
    assert.equal(String(doc.reporter), String(originalReporter));

    const indexKeys = Issue.schema.indexes().map(([spec]) => JSON.stringify(spec));
    assert.ok(indexKeys.includes(JSON.stringify({ status: 1, createdAt: -1 })));
    assert.ok(indexKeys.includes(JSON.stringify({ priority: 1, createdAt: -1 })));
    assert.ok(indexKeys.includes(JSON.stringify({ assignee: 1, status: 1 })));
    assert.ok(indexKeys.includes(JSON.stringify({ reporter: 1, createdAt: -1 })));
    assert.ok(indexKeys.includes(JSON.stringify({ createdAt: -1 })));
  });

  it('sanitizes populated reporter/assignee without exposing password hashes', () => {
    const populatedLike = {
      _id: new mongoose.Types.ObjectId(),
      issueId: 'FF-7B19E4F0',
      title: 'Sanitization test issue',
      description: 'Checks that reporter and assignee omit password hashes.',
      priority: 'high',
      status: 'open',
      reporter: {
        _id: new mongoose.Types.ObjectId(),
        name: 'Reporter User',
        role: 'developer',
        password: '$2a$12$secret_should_never_appear',
      },
      assignee: {
        _id: new mongoose.Types.ObjectId(),
        name: 'Assignee User',
        role: 'developer',
        password: '$2a$12$secret_should_never_appear',
      },
      resolvedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const output = formatPublicIssue(populatedLike);
    assert.equal('password' in output.reporter, false);
    assert.equal('password' in output.assignee, false);
    assert.deepEqual(Object.keys(output.reporter).sort(), ['id', 'name', 'role']);
    assert.deepEqual(Object.keys(output.assignee).sort(), ['id', 'name', 'role']);
  });
});
