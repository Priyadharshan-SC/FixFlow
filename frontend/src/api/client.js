import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'fixflow_access_token';

const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:5000/api';

let unauthorizedHandler = null;

export function getStoredToken() {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage unavailability cleanly
  }
}

export function clearStoredToken() {
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage unavailability cleanly
  }
}

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

export const apiClient = axios.create({
  baseURL: RAW_BASE_URL.replace(/\/+$/, ''),
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token && !config.headers?.Authorization) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url ?? '');
    const isAuthCredentialEndpoint =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (
      status === 401 &&
      !isAuthCredentialEndpoint &&
      !error?.config?.skipUnauthorizedHandler &&
      unauthorizedHandler
    ) {
      unauthorizedHandler(error);
    }

    return Promise.reject(error);
  },
);
