import { apiClient } from './client.js';

export async function listDevelopersApi(
  { page = 1, limit = 50, search } = {},
  { signal } = {},
) {
  const params = { page, limit };
  if (typeof search === 'string' && search.trim()) {
    params.search = search.trim();
  }
  const res = await apiClient.get('/users/developers', { params, signal });
  return res.data.data;
}
