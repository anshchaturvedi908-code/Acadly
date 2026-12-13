import { onlineManager } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';

import { getClientEnv } from '@shared/config/env';

let probeSequence = 0;

async function checkReachability(): Promise<boolean> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    return navigator.onLine;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    const env = getClientEnv();
    const response = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: { apikey: env.supabaseAnonKey },
      signal: controller.signal,
    });
    // Any HTTP response (even 401/404) proves network reachability
    return response.status >= 100;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Integrates TanStack Query `onlineManager` with AppState and periodic reachability
 * checks so mutations pause cleanly and cached views remain available offline.
 */
export function registerNetworkStatusMonitor(): () => void {
  let active = true;

  const sync = () => {
    const seq = ++probeSequence;
    void checkReachability().then((online) => {
      if (active && seq === probeSequence) {
        onlineManager.setOnline(online);
      }
    });
  };

  sync();

  const appStateSub = AppState.addEventListener(
    'change',
    (state: AppStateStatus) => {
      if (state === 'active') {
        sync();
      }
    },
  );

  const intervalId = setInterval(sync, 20_000);

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const onOnline = () => {
      probeSequence += 1;
      onlineManager.setOnline(true);
    };
    const onOffline = () => {
      probeSequence += 1;
      onlineManager.setOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      active = false;
      appStateSub.remove();
      clearInterval(intervalId);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }

  return () => {
    active = false;
    appStateSub.remove();
    clearInterval(intervalId);
  };
}

export function useIsOffline(): boolean {
  const [isOnline, setIsOnline] = useState(() => onlineManager.isOnline());

  useEffect(() => {
    setIsOnline(onlineManager.isOnline());
    return onlineManager.subscribe((online) => {
      setIsOnline(online);
    });
  }, []);

  return !isOnline;
}
