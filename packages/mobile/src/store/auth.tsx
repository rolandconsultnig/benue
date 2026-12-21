/**
 * Auth Context — provides login/logout state to the entire mobile app.
 * Wraps the secure token storage + API login.
 */

import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import type { AuthUser, AuthSession } from '@cewers/shared';
import { api, storeSession, clearSession, getStoredUser, getAccessToken, getRefreshToken } from '../api/client';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (phone: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Restore session on app launch
    (async () => {
      const token = await getAccessToken();
      if (token) {
        const stored = await getStoredUser();
        if (stored) setUser(stored);
      }
      setIsLoading(false);
    })();
  }, []);

  const login = async (phone: string, password: string) => {
    const session = await api.post<AuthSession>(
      '/api/auth/login',
      { phone, password },
    );
    await storeSession(session);
    setUser(session.user);
  };

  const logout = async () => {
    const refreshToken = await getRefreshToken();
    try {
      if (refreshToken) await api.post('/api/auth/logout', { refreshToken });
    } finally {
      await clearSession();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
