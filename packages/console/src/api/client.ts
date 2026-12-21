/**
 * API client — thin fetch wrapper with JWT auth and auto-refresh.
 * All endpoints are relative (uses Vite proxy in dev, or VITE_API_URL in prod).
 */

import type { AuthSession, AuthUser } from '@cewers/shared';

const API_BASE = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'cewers_access_token';
const REFRESH_KEY = 'cewers_refresh_token';
const USER_KEY = 'cewers_user';

// ─── Token storage ───────────────────────────────────────────────────────────

export function getAccessToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}
export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}
export function storeSession(session: AuthSession) {
  localStorage.setItem(TOKEN_KEY, session.accessToken);
  localStorage.setItem(REFRESH_KEY, session.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(session.user));
}
export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

// ─── Fetch with auth + auto-refresh ──────────────────────────────────────────

let isRefreshing = false;
let refreshPromise: Promise<boolean> | null = null;

async function refreshToken(): Promise<boolean> {
  const rt = getRefreshToken();
  if (!rt) return false;
  try {
    const res = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!res.ok) return false;
    const session: AuthSession = await res.json();
    storeSession(session);
    return true;
  } catch {
    return false;
  }
}

export interface ApiRequestOptions extends RequestInit {
  /** Public endpoints must not trigger token refresh or a console redirect. */
  skipAuth?: boolean;
}

export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { skipAuth = false, ...requestOptions } = options;
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(requestOptions.headers as Record<string, string>),
  };
  if (token && !skipAuth) headers['Authorization'] = `Bearer ${token}`;

  let res = await fetch(`${API_BASE}${path}`, { ...requestOptions, headers });

  // Only authenticated console requests may refresh a session or redirect.
  if (res.status === 401 && !skipAuth && !path.includes('/auth/')) {
    if (!isRefreshing) {
      isRefreshing = true;
      refreshPromise = refreshToken();
    }
    const refreshed = await refreshPromise!;
    isRefreshing = false;
    refreshPromise = null;

    if (refreshed) {
      headers['Authorization'] = `Bearer ${getAccessToken()}`;
      res = await fetch(`${API_BASE}${path}`, { ...requestOptions, headers });
    } else {
      clearSession();
      window.location.href = '/login';
      throw new Error('Session expired');
    }
  }

  if (res.status === 403) {
    const error = await res.clone().json().catch(() => null);
    if (error?.code === 'PASSWORD_CHANGE_REQUIRED') {
      const user = getStoredUser();
      if (user) localStorage.setItem(USER_KEY, JSON.stringify({ ...user, mustChangePassword: true }));
      window.location.href = '/change-password';
    }
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(error.message || `API error: ${res.status}`);
  }

  return res.status === 204 ? (undefined as T) : res.json();
}

// Convenience methods
export const api = {
  get: <T>(path: string, options?: ApiRequestOptions) => apiFetch<T>(path, options),
  post: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};
