import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, signInWithGooglePopup, signOutFirebase } from '../lib/firebase.ts';
import type { AuthUser } from '../types/tripmate.ts';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<boolean>;
  loginWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Hold custom JWT in React memory only (never localStorage)
  const jwtTokenRef = useRef<string | null>(null);
  const firebaseUserRef = useRef<FirebaseUser | null>(null);

  const getActiveBearerToken = useCallback(async (): Promise<string | null> => {
    if (jwtTokenRef.current) return jwtTokenRef.current;
    await auth.authStateReady();
    const fbUser = auth.currentUser ?? firebaseUserRef.current;
    if (fbUser) {
      return await fbUser.getIdToken();
    }
    return null;
  }, []);

  const apiFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const token = await getActiveBearerToken();
      if (!token) {
        throw new Error('Authentication required. Please sign in.');
      }
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(input, { ...init, headers });
    },
    [getActiveBearerToken],
  );

  const syncMe = useCallback(async (token: string) => {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Unable to verify session.');
    }
    const data = (await res.json()) as { user: AuthUser };
    setUser(data.user);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      firebaseUserRef.current = fbUser;
      if (fbUser) {
        jwtTokenRef.current = null;
        try {
          const idToken = await fbUser.getIdToken();
          await syncMe(idToken);
        } catch (err) {
          console.error('Firebase session sync error:', err);
          setUser(null);
        } finally {
          setLoading(false);
        }
      } else {
        if (!jwtTokenRef.current) {
          setUser(null);
        }
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [syncMe]);

  const loginWithEmail = useCallback(async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || 'Invalid email or password.');
        return false;
      }
      jwtTokenRef.current = data.token;
      setUser(data.user);
      return true;
    } catch {
      setAuthError('Network error while signing in. Please try again.');
      return false;
    }
  }, []);

  const registerWithEmail = useCallback(
    async (fullName: string, email: string, password: string): Promise<boolean> => {
      setAuthError(null);
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullName, email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setAuthError(data.error || 'Could not create account.');
          return false;
        }
        jwtTokenRef.current = data.token;
        setUser(data.user);
        return true;
      } catch {
        setAuthError('Network error while creating account. Please try again.');
        return false;
      }
    },
    [],
  );

  const loginWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    try {
      const credential = await signInWithGooglePopup();
      const idToken = await credential.user.getIdToken();
      jwtTokenRef.current = null;
      await syncMe(idToken);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
      return false;
    }
  }, [syncMe]);

  const logout = useCallback(async () => {
    jwtTokenRef.current = null;
    setUser(null);
    setAuthError(null);
    if (auth.currentUser) {
      await signOutFirebase().catch(() => undefined);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = await getActiveBearerToken();
    if (token) {
      await syncMe(token);
    }
  }, [getActiveBearerToken, syncMe]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        clearAuthError: () => setAuthError(null),
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        refreshUser,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
