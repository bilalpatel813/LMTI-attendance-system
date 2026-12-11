import { createContext, useCallback, useContext, useState } from 'react';
import { authService } from '../../features/auth/services/authService';
import { canDo } from '../../constants/permissions';

const KEY = 'lmti-session';
const AuthContext = createContext(null);

const restore = () => {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(restore);

  const login = useCallback(async (username, password) => {
    const u = await authService.login(username, password);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(u));
    } catch {
      /* ignore */
    }
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => {
    // In real mode this also signs out of Firebase Auth (no-op in mock mode).
    authService.logout().catch(() => {});
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setUser(null);
  }, []);

  const can = useCallback((permission) => canDo(user?.role, permission), [user]);

  return (
    <AuthContext.Provider value={{ user, role: user?.role || null, login, logout, can }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
