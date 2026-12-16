import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest, loadApiConfig, setAuthToken } from '../config/api';

const USER_STORAGE_KEY = 'farmfresh_user_profile';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        await loadApiConfig();
        const savedUser = await AsyncStorage.getItem(USER_STORAGE_KEY);
        if (savedUser) {
          setUser(JSON.parse(savedUser));
        }
        // Silently refresh user from server if token exists
        try {
          const me = await apiRequest('/api/auth/me');
          if (me && me.authenticated && me.user) {
            setUser(me.user);
            await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me.user));
          }
        } catch (_) {
          // Keep cached state if offline
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function login(role, email, password) {
    const endpoint = role === 'farmer' ? '/api/auth/login/farmer' : '/api/auth/login/buyer';
    const data = await apiRequest(endpoint, {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), password, remember_me: true },
    });
    if (!data.success || !data.token || !data.user) {
      throw new Error(data.error || 'Login failed');
    }
    await setAuthToken(data.token);
    setUser(data.user);
    await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    return data.user;
  }

  async function loginAdmin(email, password, adminSecretCode) {
    const data = await apiRequest('/api/auth/login/admin', {
      method: 'POST',
      body: {
        email: email.trim().toLowerCase(),
        password,
        admin_secret_code: adminSecretCode.trim(),
        remember_me: true,
      },
    });
    if (!data.success || !data.token || !data.user) {
      throw new Error(data.error || 'Admin authentication failed');
    }
    await setAuthToken(data.token);
    setUser(data.user);
    await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    return data.user;
  }

  async function register(role, payload) {
    const endpoint = role === 'farmer' ? '/api/auth/register/farmer' : '/api/auth/register/buyer';
    const data = await apiRequest(endpoint, {
      method: 'POST',
      body: payload,
    });
    if (!data.success) {
      throw new Error(data.error || 'Registration failed');
    }
    if (data.token && data.user) {
      await setAuthToken(data.token);
      setUser(data.user);
      await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    }
    return data;
  }

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch (_) {
      // Ignore network errors on logout
    }
    await setAuthToken(null);
    await AsyncStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
  }

  async function refreshUser() {
    try {
      const me = await apiRequest('/api/auth/me');
      if (me && me.authenticated && me.user) {
        setUser(me.user);
        await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me.user));
        return me.user;
      }
    } catch (_) {}
    return null;
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, loginAdmin, register, logout, setUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
