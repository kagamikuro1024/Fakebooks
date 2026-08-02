import axios from 'axios';

export function resolveApiBaseUrl(configured: string | undefined, hostname: string): string {
  if (!configured) return '/api';
  const apiHost = new URL(configured, window.location.origin).hostname;
  return ['localhost', '127.0.0.1'].includes(apiHost) && !['localhost', '127.0.0.1'].includes(hostname)
    ? '/api'
    : configured;
}

const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL, window.location.hostname);

export type SessionExpiredHandler = () => void;

let onSessionExpired: SessionExpiredHandler | null = null;

export function setSessionExpiredHandler(handler: SessionExpiredHandler | null) {
  onSessionExpired = handler;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url: string = error.config?.url || '';
    const isAuthEndpoint =
      url.includes('/auth/login') || url.includes('/auth/me') || url.includes('/auth/logout');

    if (status === 401 && !isAuthEndpoint && onSessionExpired) {
      onSessionExpired();
    }

    if (error.response?.data) {
      return Promise.reject(error.response.data);
    }
    return Promise.reject({
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: error.message || 'Lỗi kết nối server',
      },
    });
  },
);
