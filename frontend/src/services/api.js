import axios from 'axios';

const configuredApiBase = import.meta.env.VITE_API_URL?.trim();
const rawApiBase = configuredApiBase || '/api/v1';
const normalizedApiBase = rawApiBase.replace(/\/+$/, '').replace(/\/health$/i, '');

if (normalizedApiBase !== rawApiBase.replace(/\/+$/, '')) {
  console.warn(`VITE_API_URL should point to the API base, not its /health endpoint. Using "${normalizedApiBase}".`);
}

const API_BASE = normalizedApiBase;

export function clearLegacyTokenStorage() {
  try {
    localStorage.removeItem('coachingos_access_token');
    localStorage.removeItem('coachingos_refresh_token');
  } catch {
    // ignore storage access issues
  }
}

function getCookie(name) {
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
  return match ? decodeURIComponent(match[2]) : null;
}

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const csrf = getCookie('coachingos_csrf');
  if (csrf && config.method && !['get', 'head', 'options'].includes(config.method.toLowerCase())) {
    config.headers['X-CSRF-Token'] = csrf;
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      !original._retry &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/refresh') &&
      !original.url?.includes('/auth/accept-invite')
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api
            .post('/auth/refresh', { deviceType: 'web' })
            .finally(() => {
              refreshPromise = null;
            });
        }
        await refreshPromise;
        return api(original);
      } catch (refreshErr) {
        if (!original.url?.includes('/auth/me')) {
          window.dispatchEvent(new CustomEvent('coachingos:session-expired'));
        }
        return Promise.reject(refreshErr);
      }
    }
    return Promise.reject(error);
  }
);

export function getApiFileUrl(path) {
  return `${API_BASE}${path}`;
}

export async function downloadProtectedFile(path, filename) {
  const res = await api.get(path, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default api;
