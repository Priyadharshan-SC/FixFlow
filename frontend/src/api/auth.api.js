import { apiClient } from './client.js';

export async function loginApi({ email, password }) {
  const res = await apiClient.post('/auth/login', { email, password });
  return res.data.data;
}

export async function registerApi({ name, email, password }) {
  const res = await apiClient.post('/auth/register', { name, email, password });
  return res.data.data;
}

export async function getMeApi({ signal, skipUnauthorizedHandler = false } = {}) {
  const res = await apiClient.get('/auth/me', {
    signal,
    skipUnauthorizedHandler,
  });
  return res.data.data.user;
}
