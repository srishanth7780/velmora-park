import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let accessToken = sessionStorage.getItem('velmora_access_token') || null;
let onAuthFailureCallback = null;

export function setAccessToken(token) {
  accessToken = token || null;
  if (token) {
    sessionStorage.setItem('velmora_access_token', token);
  } else {
    sessionStorage.removeItem('velmora_access_token');
  }
}

export function getAccessToken() {
  return accessToken;
}

export function registerAuthFailureHandler(cb) {
  onAuthFailureCallback = cb;
}

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `vlm-${crypto.randomUUID()}`;
  }
  return `vlm-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Send HttpOnly refresh cookie automatically
  timeout: 30000,
});

// Request interceptor: attach Bearer access token + automatic Idempotency-Key on POST /orders
apiClient.interceptors.request.use((config) => {
  if (accessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  const isCheckoutPost =
    config.method?.toLowerCase() === 'post' &&
    /^\/?orders\/?$/.test(String(config.url || ''));

  if (isCheckoutPost && !config.headers['Idempotency-Key']) {
    config.headers['Idempotency-Key'] = generateIdempotencyKey();
  }

  return config;
});

// Silent 401 refresh-token interceptor with concurrent request queue
let isRefreshing = false;
let pendingQueue = [];

function flushQueue(error, newToken = null) {
  pendingQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(newToken);
  });
  pendingQueue = [];
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = String(originalRequest?.url || '');

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (status === 401 && !originalRequest?._retry && !isAuthEndpoint) {
      originalRequest._retry = true;

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({
            resolve: (newToken) => {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
              resolve(apiClient(originalRequest));
            },
            reject,
          });
        });
      }

      isRefreshing = true;
      try {
        const refreshRes = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        );
        const newToken = refreshRes.data?.data?.accessToken;
        if (!newToken) throw new Error('Refresh returned no access token');

        setAccessToken(newToken);
        flushQueue(null, newToken);

        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        setAccessToken(null);
        flushQueue(refreshError, null);
        if (typeof onAuthFailureCallback === 'function') {
          onAuthFailureCallback();
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);
