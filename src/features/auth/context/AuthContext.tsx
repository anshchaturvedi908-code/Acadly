import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { queryClient, supabase } from '@shared/api';

import { processAuthCallbackUrl } from '../api/authApi';

interface AuthContextValue {
  isInitialized: boolean;
  isAuthenticated: boolean;
  isPasswordRecovery: boolean;
  userId: string | null;
  clearPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const handleDeepLink = async (url: string | null) => {
      if (!url) {
        return;
      }
      try {
        await processAuthCallbackUrl(url);
      } catch {
        // Invalid or expired callback links leave auth state unchanged
      }
    };

    void Linking.getInitialURL().then((initialUrl) => {
      void handleDeepLink(initialUrl);
    });

    const linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      void handleDeepLink(url);
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) {
        return;
      }
      setSession(data.session ?? null);
      setIsInitialized(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) {
        return;
      }
      setSession(nextSession ?? null);
      setIsInitialized(true);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        queryClient.clear();
      }
    });

    return () => {
      isMounted = false;
      linkingSubscription.remove();
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isInitialized,
      isAuthenticated: Boolean(session?.user?.id),
      isPasswordRecovery,
      // Expose only the opaque user UUID; never propagate email/phone/metadata
      userId: session?.user?.id ?? null,
      clearPasswordRecovery,
    }),
    [clearPasswordRecovery, isInitialized, isPasswordRecovery, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
