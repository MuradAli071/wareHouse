import axios from 'axios';

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || '/api';
const parsedApiBaseUrl = new URL(
  configuredApiBaseUrl,
  typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
);

export const API_BASE_URL = parsedApiBaseUrl.href.replace(/\/+$/, '');
export const API_ORIGIN = parsedApiBaseUrl.origin;

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

apiClient.interceptors.response.use(undefined, (error) => {
  const requestUrl = error.config?.url || '';
  if (
    error.response?.status === 401 &&
    !requestUrl.startsWith('/auth/login') &&
    !requestUrl.startsWith('/auth/session')
  ) {
    window.dispatchEvent(new Event('warehouse:session-expired'));
  }
  return Promise.reject(error);
});

export default apiClient;
