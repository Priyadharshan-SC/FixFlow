import crypto from 'node:crypto';

export const ISSUE_ID_PREFIX = 'FF-';
export const ISSUE_ID_RANDOM_BYTES = 4;
export const ISSUE_ID_REGEX = /^FF-[0-9A-F]{8}$/;

/**
 * Generate a cryptographically random human-readable issue identifier (e.g., FF-A83D91C2).
 */
export function generateIssueId() {
  const randomHex = crypto.randomBytes(ISSUE_ID_RANDOM_BYTES).toString('hex').toUpperCase();
  return `${ISSUE_ID_PREFIX}${randomHex}`;
}
