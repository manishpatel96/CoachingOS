import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api, { clearLegacyTokenStorage } from '../services/api';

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
    clearLegacyTokenStorage();
    fetchMe();
  }, [fetchMe]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password, deviceType: 'web' });
    const { user: u } = res.data.data;
    setUser(u);
    return u;
  };

  const registerInstitute = async (payload) => {
    const res = await api.post('/auth/register-institute', payload);
    const { user: u } = res.data.data;
    setUser(u);
    return u;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // ignore network error on logout
    } finally {
      clearLegacyTokenStorage();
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
