import { apiClient } from './client.js';

export async function getDashboardStatsApi({ signal } = {}) {
  const res = await apiClient.get('/dashboard/stats', { signal });
  return res.data.data;
}

export async function getDashboardActivityApi({ limit = 10 } = {}, { signal } = {}) {
  const res = await apiClient.get('/dashboard/activity', {
    params: { limit },
    signal,
  });
  return res.data.data;
}
