import React, { createContext, useState, useEffect, useContext } from 'react';
import { api } from '../utils/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Validate active sessions on load
  useEffect(() => {
    const loadUser = async () => {
      const token = localStorage.getItem('qc_token');
      if (token) {
        try {
          const res = await api.get('/auth/me');
          if (res.success) {
            setUser(res.business);
          } else {
            logout();
          }
        } catch (error) {
          console.error('Failed to restore auth session:', error.message);
          logout();
        }
      }
      setLoading(false);
    };
    loadUser();
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.success && res.token) {
        localStorage.setItem('qc_token', res.token);
        setUser(res.business);
        return { success: true };
      }
      return { success: false, message: res.message || 'Login failed.' };
    } catch (error) {
      return { success: false, message: error.message || 'An error occurred.' };
    } finally {
      setLoading(false);
    }
  };

  const register = async (name, email, password) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/register', { name, email, password });
      if (res.success && res.token) {
        localStorage.setItem('qc_token', res.token);
        setUser(res.business);
        return { success: true };
      }
      return { success: false, message: res.message || 'Registration failed.' };
    } catch (error) {
      return { success: false, message: error.message || 'An error occurred.' };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('qc_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
