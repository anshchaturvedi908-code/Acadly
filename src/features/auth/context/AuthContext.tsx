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
import { getClientEnv } from '@shared/config/env';
import { isTrustedRedirectUri, redactErrorForUser } from '@shared/security';

import { processAuthCallbackUrl } from '../api/authApi';

interface AuthContextValue {
  isInitialized: boolean;
  isAuthenticated: boolean;
  isPasswordRecovery: boolean;
  userId: string | null;
  authError: string | null;
  pendingDeepLinkUrl: string | null;
  clearPasswordRecovery: () => void;
  clearAuthError: () => void;
  clearPendingDeepLink: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: React.ReactNode;
}

function isProtectedFeatureDeepLink(url: string): boolean {
  const env = getClientEnv();
  if (!isTrustedRedirectUri(url, env.appScheme)) {
    return false;
  }
  return (
    !url.includes('auth/callback') &&
    !url.includes('+expo-auth-session') &&
    /(group-study|study-ai|wellbeing|profile)/i.test(url)
  );
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingDeepLinkUrl, setPendingDeepLinkUrl] = useState<string | null>(
    null,
  );

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const clearPendingDeepLink = useCallback(() => {
    setPendingDeepLinkUrl(null);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const handleDeepLink = async (url: string | null): Promise<void> => {
      if (!url) {
        return;
      }
      try {
        const result = await processAuthCallbackUrl(url);
        if (isMounted && result.isRecovery) {
          setIsPasswordRecovery(true);
        } else if (isMounted && !result.handled && isProtectedFeatureDeepLink(url)) {
          const { data } = await supabase.auth.getSession();
          if (isMounted && !data.session?.user?.id) {
            setPendingDeepLinkUrl(url);
          }
        }
      } catch (err) {
        if (isMounted) {
          setAuthError(redactErrorForUser(err));
        }
      }
    };

    // Coordinate initial URL callback & initial session restoration cleanly
    // before unveiling navigation to avoid Auth flash or startup lockup.
    void Promise.allSettled([
      Linking.getInitialURL()
        .then((initialUrl) => handleDeepLink(initialUrl))
        .catch((err) => {
          if (isMounted) {
            setAuthError(redactErrorForUser(err));
          }
        }),
      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (isMounted) {
            setSession(data.session ?? null);
          }
        })
        .catch(() => {
          if (isMounted) {
            setSession(null);
          }
        }),
    ]).finally(() => {
      if (isMounted) {
        setIsInitialized(true);
      }
    });

    const linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      void handleDeepLink(url);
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
        setPendingDeepLinkUrl(null);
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
      userId: session?.user?.id ?? null,
      authError,
      pendingDeepLinkUrl,
      clearPasswordRecovery,
      clearAuthError,
      clearPendingDeepLink,
    }),
    [
      authError,
      clearAuthError,
      clearPasswordRecovery,
      clearPendingDeepLink,
      isInitialized,
      isPasswordRecovery,
      pendingDeepLinkUrl,
      session,
    ],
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
