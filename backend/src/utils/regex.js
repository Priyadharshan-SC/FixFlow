/**
 * Escape all regular expression metacharacters so user search terms match literally.
 */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
