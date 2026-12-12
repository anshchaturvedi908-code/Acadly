import { createClient } from '@supabase/supabase-js';
import { AppState, type AppStateStatus } from 'react-native';

import { getClientEnv } from '@shared/config/env';
import { secureStorage } from '@shared/security';

import type { Database } from './database.types';

const env = getClientEnv();

export const supabase = createClient<Database>(
  env.supabaseUrl,
  env.supabaseAnonKey,
  {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  },
);

let isAutoRefreshRegistered = false;

/**
 * Suspends background token refresh timers when the app is backgrounded
 * and resumes them when foregrounded to save battery and prevent stale sessions.
 */
export function registerSupabaseAppStateRefresh(): () => void {
  if (isAutoRefreshRegistered) {
    return () => {};
  }
  isAutoRefreshRegistered = true;

  const handleStateChange = (state: AppStateStatus) => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  };

  if (AppState.currentState === 'active') {
    void supabase.auth.startAutoRefresh();
  }

  const subscription = AppState.addEventListener('change', handleStateChange);
  return () => {
    isAutoRefreshRegistered = false;
    subscription.remove();
  };
}
