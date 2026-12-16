import { apiClient } from './client.js';

export async function listIssueActivityApi(
  issueId,
  { page = 1, limit = 20 } = {},
  { signal } = {},
) {
  const res = await apiClient.get(`/issues/${encodeURIComponent(issueId)}/activity`, {
    params: { page, limit },
    signal,
  });
  return res.data.data;
}
