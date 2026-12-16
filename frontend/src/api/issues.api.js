import { apiClient } from './client.js';

function cleanIssueQueryParams(params = {}) {
  const cleaned = {};

  if (params.page != null && params.page !== '') {
    cleaned.page = Number(params.page);
  }
  if (params.limit != null && params.limit !== '') {
    cleaned.limit = Number(params.limit);
  }
  if (typeof params.search === 'string' && params.search.trim()) {
    cleaned.search = params.search.trim();
  }
  if (params.status) {
    cleaned.status = params.status;
  }
  if (params.priority) {
    cleaned.priority = params.priority;
  }
  if (params.assignee) {
    cleaned.assignee = params.assignee;
  } else if (typeof params.assignedToMe === 'boolean') {
    cleaned.assignedToMe = String(params.assignedToMe);
  }

  if (params.reporter) {
    cleaned.reporter = params.reporter;
  } else if (typeof params.reportedByMe === 'boolean') {
    cleaned.reportedByMe = String(params.reportedByMe);
  }

  if (params.sortBy) {
    cleaned.sortBy = params.sortBy;
  }
  if (params.sortOrder) {
    cleaned.sortOrder = params.sortOrder;
  }

  return cleaned;
}

export async function listIssuesApi(params = {}, { signal } = {}) {
  const res = await apiClient.get('/issues', {
    params: cleanIssueQueryParams(params),
    signal,
  });
  return res.data.data;
}

export async function getIssueByIdApi(id, { signal } = {}) {
  const res = await apiClient.get(`/issues/${encodeURIComponent(id)}`, { signal });
  return res.data.data.issue;
}

export async function createIssueApi({ title, description, priority }) {
  const res = await apiClient.post('/issues', { title, description, priority });
  return res.data.data.issue;
}

export async function updateIssueApi(id, updates) {
  const payload = {};
  if (updates.title !== undefined) payload.title = updates.title;
  if (updates.description !== undefined) payload.description = updates.description;
  if (updates.priority !== undefined) payload.priority = updates.priority;

  const res = await apiClient.patch(`/issues/${encodeURIComponent(id)}`, payload);
  return res.data.data.issue;
}

export async function assignIssueApi(id, assigneeId) {
  const res = await apiClient.patch(`/issues/${encodeURIComponent(id)}/assign`, {
    assigneeId,
  });
  return res.data.data.issue;
}

export async function updateIssueStatusApi(id, status) {
  const res = await apiClient.patch(`/issues/${encodeURIComponent(id)}/status`, {
    status,
  });
  return res.data.data.issue;
}

export async function deleteIssueApi(id) {
  const res = await apiClient.delete(`/issues/${encodeURIComponent(id)}`);
  return res.data.data;
}
