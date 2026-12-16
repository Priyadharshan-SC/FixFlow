import { apiClient } from './client.js';

export async function listCommentsApi(issueId, { page = 1, limit = 20 } = {}, { signal } = {}) {
  const res = await apiClient.get(`/issues/${encodeURIComponent(issueId)}/comments`, {
    params: { page, limit },
    signal,
  });
  return res.data.data;
}

export async function addCommentApi(issueId, content) {
  const res = await apiClient.post(`/issues/${encodeURIComponent(issueId)}/comments`, {
    content,
  });
  return res.data.data.comment;
}
