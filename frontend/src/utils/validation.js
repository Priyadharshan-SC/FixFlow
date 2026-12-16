import { COMMENT_MAX_LENGTH } from '../constants/activity.constants.js';
import { ISSUE_LIMITS } from '../constants/issue.constants.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function getUtf8ByteLength(value) {
  if (typeof value !== 'string') return 0;
  return new TextEncoder().encode(value).length;
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  const trimmedEmail = typeof email === 'string' ? email.trim() : '';

  if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address';
  }
  if (!password) {
    errors.password = 'Password is required';
  } else if (getUtf8ByteLength(password) > 72) {
    errors.password = 'Password must not exceed 72 UTF-8 bytes';
  }
  return errors;
}

export function validateRegisterForm({ name, email, password, confirmPassword }) {
  const errors = {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim() : '';

  if (cleanName.length < 2 || cleanName.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters';
  }
  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
    errors.email = 'Please enter a valid email address';
  }
  if (!password || password.length < 8) {
    errors.password = 'Password must be at least 8 characters long';
  } else if (getUtf8ByteLength(password) > 72) {
    errors.password = 'Password must not exceed 72 UTF-8 bytes';
  }
  if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match';
  }
  return errors;
}

export function validateIssueForm({ title, description }) {
  const errors = {};
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanDesc = typeof description === 'string' ? description.trim() : '';

  if (cleanTitle.length < ISSUE_LIMITS.TITLE_MIN || cleanTitle.length > ISSUE_LIMITS.TITLE_MAX) {
    errors.title = `Title must be between ${ISSUE_LIMITS.TITLE_MIN} and ${ISSUE_LIMITS.TITLE_MAX} characters`;
  }
  if (
    cleanDesc.length < ISSUE_LIMITS.DESCRIPTION_MIN ||
    cleanDesc.length > ISSUE_LIMITS.DESCRIPTION_MAX
  ) {
    errors.description = `Description must be between ${ISSUE_LIMITS.DESCRIPTION_MIN} and ${ISSUE_LIMITS.DESCRIPTION_MAX} characters`;
  }
  return errors;
}

export function validateCommentContent(content) {
  const clean = typeof content === 'string' ? content.trim() : '';
  if (clean.length === 0) {
    return 'Comment cannot be empty';
  }
  if (clean.length > COMMENT_MAX_LENGTH) {
    return `Comment must not exceed ${COMMENT_MAX_LENGTH} characters`;
  }
  return '';
}

export function sanitizeInternalRedirect(path, fallback = '/dashboard') {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
    return fallback;
  }
  return path;
}
