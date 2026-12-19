import { createContext, useContext, useState, useEffect } from 'react';
import api from '../axios';

const AuthContext = createContext();
const AUTH_SESSION_MARKER = 'indutrack.authenticated';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [contextStr, setContextStr] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchUser = () => {
    // Avoid an expected 401 request on every public-page load. The marker is
    // only a client-side hint; the API remains the source of truth whenever a
    // browser has successfully completed login in this session/profile.
    if (window.sessionStorage.getItem(AUTH_SESSION_MARKER) !== '1') {
      setLoading(false);
      return Promise.resolve(null);
    }

    return api.get('/profile')
      .then(res => {
        setUser(res.data.user || res.data); // depending on how profile returns
        setRole(res.data.role);
        setContextStr(res.data.context || '');
      })
      .catch(() => {
        window.sessionStorage.removeItem(AUTH_SESSION_MARKER);
        setUser(null);
        setRole(null);
        setContextStr('');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchUser();
  }, []);

  const login = (data) => {
    window.sessionStorage.setItem(AUTH_SESSION_MARKER, '1');
    setUser(data.user);
    setRole(data.role);
    setContextStr(data.context || '');
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (e) {
      console.error(e);
    }
    setUser(null);
    window.sessionStorage.removeItem(AUTH_SESSION_MARKER);
    setRole(null);
    setContextStr('');
  };

  return (
    <AuthContext.Provider value={{ user, role, context: contextStr, loading, login, logout, setRole, fetchUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
