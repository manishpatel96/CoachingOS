import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

let inMemoryAccessToken = localStorage.getItem('coachingos_access_token') || null;

export function setInMemoryToken(token) {
  inMemoryAccessToken = token;
  if (token) localStorage.setItem('coachingos_access_token', token);
  else localStorage.removeItem('coachingos_access_token');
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
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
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
      !original.url?.includes('/auth/refresh')
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          const refreshToken = localStorage.getItem('coachingos_refresh_token');
          refreshPromise = api
            .post('/auth/refresh', refreshToken ? { refreshToken } : {})
            .finally(() => {
              refreshPromise = null;
            });
        }
        const res = await refreshPromise;
        const newAccess = res.data?.data?.accessToken;
        const newRefresh = res.data?.data?.refreshToken;
        if (newAccess) setInMemoryToken(newAccess);
        if (newRefresh) localStorage.setItem('coachingos_refresh_token', newRefresh);
        return api(original);
      } catch {
        setInMemoryToken(null);
        localStorage.removeItem('coachingos_refresh_token');
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  }
);

export function getApiFileUrl(path) {
  const token = inMemoryAccessToken || '';
  const sep = path.includes('?') ? '&' : '?';
  return `${API_BASE}${path}${token ? `${sep}_t=${Date.now()}` : ''}`;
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
