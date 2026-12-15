import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, getBetterAuth } from '../lib/supabase.js';
import { debugLog } from '../lib/debugLog.js';

const AuthContext = createContext(null);

function getRedirectBaseUrl() {
  const production = (import.meta.env.VITE_APP_URL || 'https://shopeto.org').replace(/\/$/, '');
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return origin;
    }
  }
  return production;
}

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [justRegistered, setJustRegistered] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const consumeMagicLink = async () => {
      if (typeof window === 'undefined') return;
      const path = window.location.pathname;
      if (path === '/update-password' || path === '/reset-password') return;
      const params = new URLSearchParams(window.location.search);
      const token = params.get('token');
      if (!token) return;
      const betterAuth = getBetterAuth();
      if (!betterAuth?.magicLink?.verify) return;
      await betterAuth.magicLink.verify({ query: { token } });
    };

    consumeMagicLink()
      .catch(() => {})
      .finally(() => {
        supabase.auth.getSession().then(({ data, error }) => {
          debugLog('AuthContext.jsx:getSession', 'getSession_result', {
            hasSession: !!data?.session,
            errorMessage: error?.message ?? null
          }, 'H3');
          if (!isMounted) return;
          setSession(data?.session ?? null);
          setUser(data?.session?.user ?? null);
          setLoading(false);
        });
      });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const baseUrl = getRedirectBaseUrl();

  const value = {
    session,
    user,
    loading,
    justRegistered,
    clearJustRegistered: () => setJustRegistered(false),
    setJustRegistered,
    signIn: async (params) => {
      const betterAuth = getBetterAuth();
      if (betterAuth?.signIn?.email) {
        const result = await betterAuth.signIn.email({
          email: params.email,
          password: params.password,
          callbackURL: baseUrl
        });
        if (result?.error) {
          const message = result.error.message || result.error.statusText || 'Sign in failed';
          return { data: { user: null, session: null }, error: { message } };
        }
        const sessionResult = await supabase.auth.getSession();
        const nextSession = sessionResult.data?.session ?? null;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        if (!nextSession) {
          return {
            data: { user: null, session: null },
            error: { message: 'Signed in, but no session was stored. Try refreshing.' }
          };
        }
        return sessionResult;
      }
      return supabase.auth.signInWithPassword(params);
    },
    signUp: (params) =>
      supabase.auth.signUp({
        ...params,
        name: params.name || params.email?.split('@')[0] || 'User',
        options: { emailRedirectTo: baseUrl }
      }),
    signOut: async () => {
      const result = await supabase.auth.signOut();
      setSession(null);
      setUser(null);
      return result;
    },
    resetPasswordForEmail: async (email) => {
      const betterAuth = getBetterAuth();
      const redirectTo = `${baseUrl}/update-password`;
      if (betterAuth?.requestPasswordReset) {
        const result = await betterAuth.requestPasswordReset({ email, redirectTo });
        if (result?.error) {
          return { data: {}, error: { message: result.error.message || 'Could not send reset email' } };
        }
        return { data: {}, error: null };
      }
      return supabase.auth.resetPasswordForEmail(email, { redirectTo });
    },
    signInWithOtp: async (params) => {
      const betterAuth = getBetterAuth();
      if (betterAuth?.signIn?.magicLink) {
        const result = await betterAuth.signIn.magicLink({
          email: params.email,
          callbackURL: baseUrl
        });
        if (result?.error) {
          return { data: {}, error: { message: result.error.message || 'Could not send login link' } };
        }
        return { data: {}, error: null };
      }
      return supabase.auth.signInWithOtp({
        ...params,
        options: { emailRedirectTo: baseUrl }
      });
    }
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
};
