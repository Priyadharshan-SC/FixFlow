import { describe, expect, it } from 'vitest';
import { extractApiError } from '../src/utils/errors.js';
import {
  formatActivityHeadline,
  formatDateTime,
  formatRelativeTime,
  getPriorityMeta,
  getStatusMeta,
} from '../src/utils/formatters.js';
import {
  sanitizeInternalRedirect,
  validateCommentContent,
  validateIssueForm,
  validateLoginForm,
  validateRegisterForm,
} from '../src/utils/validation.js';

describe('Frontend utilities (formatters, errors, validation)', () => {
  it('maps status and priority labels cleanly', () => {
    expect(getStatusMeta('open').label).toBe('Open');
    expect(getStatusMeta('in_progress').label).toBe('In Progress');
    expect(getStatusMeta('resolved').label).toBe('Resolved');

    expect(getPriorityMeta('low').label).toBe('Low');
    expect(getPriorityMeta('medium').label).toBe('Medium');
    expect(getPriorityMeta('high').label).toBe('High');
    expect(getPriorityMeta('critical').label).toBe('Critical');
  });

  it('formats dates and activity headlines including missing actors safely', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('2026-12-16T05:00:00.000Z')).not.toBe('—');
    expect(formatRelativeTime(new Date().toISOString())).toBe('just now');

    expect(
      formatActivityHeadline({
        actor: { name: 'Alice Admin' },
        action: 'status_changed',
        changes: [{ field: 'status', previousValue: 'open', newValue: 'in_progress' }],
      }),
    ).toBe('Alice Admin changed status from Open to In Progress');

    expect(
      formatActivityHeadline({
        actor: null,
        action: 'issue_deleted',
        issueId: 'FF-12345678',
      }),
    ).toBe('System / Removed User permanently deleted FF-12345678');

    expect(
      formatActivityHeadline({
        actor: { name: 'Dev One' },
        action: 'future_unknown',
      }),
    ).toContain('recorded event');
  });

  it('extracts field and server messages cleanly from Axios errors', () => {
    const validationErr = extractApiError({
      response: {
        status: 400,
        data: {
          message: 'Validation failed',
          errors: [{ path: 'title', message: 'Title is too short' }],
        },
      },
    });
    expect(validationErr.status).toBe(400);
    expect(validationErr.fieldErrors.title).toBe('Title is too short');

    const networkErr = extractApiError({ request: {} });
    expect(networkErr.status).toBe(0);
    expect(networkErr.message).toMatch(/Unable to reach the FixFlow server/i);
  });

  it('enforces password byte limits, form constraints, and safe redirects', () => {
    expect(validateLoginForm({ email: 'bad', password: '' })).toEqual({
      email: 'Please enter a valid email address',
      password: 'Password is required',
    });

    const regErr = validateRegisterForm({
      name: 'A',
      email: 'user@example.com',
      password: '😀'.repeat(19), // 76 UTF-8 bytes > 72
      confirmPassword: 'different',
    });
    expect(regErr.name).toBeTruthy();
    expect(regErr.password).toMatch(/72 UTF-8 bytes/);
    expect(regErr.confirmPassword).toBe('Passwords do not match');

    expect(validateIssueForm({ title: 'Hi', description: 'Short' })).toEqual({
      title: 'Title must be between 5 and 150 characters',
      description: 'Description must be between 10 and 5000 characters',
    });

    expect(validateCommentContent('   ')).toBe('Comment cannot be empty');
    expect(sanitizeInternalRedirect('/issues/123')).toBe('/issues/123');
    expect(sanitizeInternalRedirect('https://evil.example.com')).toBe('/dashboard');
    expect(sanitizeInternalRedirect('//evil.example.com')).toBe('/dashboard');
  });
});
