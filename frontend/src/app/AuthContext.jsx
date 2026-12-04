import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api, { setInMemoryToken } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data);
      return res.data.data;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const hasToken = localStorage.getItem('coachingos_access_token');
    if (hasToken) {
      fetchMe();
    } else {
      fetchMe();
    }
  }, [fetchMe]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password, deviceType: 'web' });
    const { user: u, accessToken, refreshToken } = res.data.data;
    if (accessToken) setInMemoryToken(accessToken);
    if (refreshToken) localStorage.setItem('coachingos_refresh_token', refreshToken);
    setUser(u);
    return u;
  };

  const registerInstitute = async (payload) => {
    const res = await api.post('/auth/register-institute', payload);
    const { user: u, accessToken, refreshToken } = res.data.data;
    if (accessToken) setInMemoryToken(accessToken);
    if (refreshToken) localStorage.setItem('coachingos_refresh_token', refreshToken);
    setUser(u);
    return u;
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem('coachingos_refresh_token');
      await api.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } catch {
      // ignore
    } finally {
      setInMemoryToken(null);
      localStorage.removeItem('coachingos_refresh_token');
      setUser(null);
    }
  };

  const hasRole = (...roles) => {
    if (!user?.roles) return false;
    return roles.some((r) => user.roles.includes(r));
  };

  const hasPermission = (...perms) => {
    if (!user) return false;
    if (user.roles?.includes('super_admin')) return true;
    return perms.every((p) => user.permissions?.includes(p));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        registerInstitute,
        refreshMe: fetchMe,
        hasRole,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
