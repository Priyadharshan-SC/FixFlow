import { describe, expect, it } from 'vitest';
import {
  canAssignIssue,
  canDeleteIssue,
  canEditIssue,
  canEditIssuePriority,
  canListDevelopers,
  canUnassignIssue,
  getStatusTransitionOptions,
} from '../src/utils/permissions.js';

describe('Role and resource-level UI permission matrix', () => {
  const admin = { id: 'u-admin', role: 'admin' };
  const devReporter = { id: 'u-dev1', role: 'developer' };
  const devAssignee = { id: 'u-dev2', role: 'developer' };
  const devOther = { id: 'u-dev3', role: 'developer' };

  const openUnassigned = {
    id: 'i-1',
    status: 'open',
    reporter: { id: 'u-dev1', name: 'Dev 1', role: 'developer' },
    assignee: null,
  };
  const openAssigned = {
    id: 'i-2',
    status: 'open',
    reporter: { id: 'u-dev1', name: 'Dev 1', role: 'developer' },
    assignee: { id: 'u-dev2', name: 'Dev 2', role: 'developer' },
  };
  const inProgressIssue = {
    id: 'i-3',
    status: 'in_progress',
    reporter: { id: 'u-dev1', name: 'Dev 1', role: 'developer' },
    assignee: { id: 'u-dev2', name: 'Dev 2', role: 'developer' },
  };
  const resolvedIssue = {
    id: 'i-4',
    status: 'resolved',
    reporter: { id: 'u-dev1', name: 'Dev 1', role: 'developer' },
    assignee: { id: 'u-dev2', name: 'Dev 2', role: 'developer' },
  };

  it('matches backend editing and priority rules accurately', () => {
    expect(canEditIssue(openAssigned, devReporter)).toBe(true);
    expect(canEditIssue(inProgressIssue, devReporter)).toBe(false);
    expect(canEditIssue(openAssigned, devAssignee)).toBe(false);
    expect(canEditIssue(openAssigned, devOther)).toBe(false);
    expect(canEditIssue(resolvedIssue, admin)).toBe(true);

    expect(canEditIssuePriority(openAssigned, admin)).toBe(true);
    expect(canEditIssuePriority(openAssigned, devReporter)).toBe(false);
  });

  it('restricts assignment, unassignment, deletion, and developer directory strictly to admin', () => {
    expect(canAssignIssue(openUnassigned, admin)).toBe(true);
    expect(canAssignIssue(resolvedIssue, admin)).toBe(false);
    expect(canAssignIssue(openUnassigned, devReporter)).toBe(false);

    expect(canUnassignIssue(openAssigned, admin)).toBe(true);
    expect(canUnassignIssue(inProgressIssue, admin)).toBe(false);

    expect(canDeleteIssue(openAssigned, admin)).toBe(true);
    expect(canDeleteIssue(openAssigned, devReporter)).toBe(false);
    expect(canListDevelopers(admin)).toBe(true);
    expect(canListDevelopers(devReporter)).toBe(false);
  });

  it('enforces workflow transition options and blocked preconditions', () => {
    expect(getStatusTransitionOptions(openUnassigned, admin).options).toEqual([]);
    expect(getStatusTransitionOptions(openUnassigned, admin).blockedReason).toMatch(/Assign a developer/);

    expect(getStatusTransitionOptions(openAssigned, devAssignee).options).toEqual(['in_progress']);
    expect(getStatusTransitionOptions(openAssigned, devOther).options).toEqual([]);

    expect(getStatusTransitionOptions(inProgressIssue, devAssignee).options).toEqual(['resolved']);
    expect(getStatusTransitionOptions(resolvedIssue, devAssignee).options).toEqual([]);
    expect(getStatusTransitionOptions(resolvedIssue, devAssignee).blockedReason).toMatch(/administrator/);
    expect(getStatusTransitionOptions(resolvedIssue, admin).options).toEqual(['open']);
  });
});
