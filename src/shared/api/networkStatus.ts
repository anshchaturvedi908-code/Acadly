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
  const timeoutId = setTimeout(() => controller.abort(), 2000);

  try {
    const env = getClientEnv();
    const response = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: { apikey: env.supabaseAnonKey },
      redirect: 'manual',
      signal: controller.signal,
    });
    // Reject captive-portal redirects and 5xx outages while accepting 2xx/4xx API responses
    if (response.type === 'opaqueredirect') {
      return false;
    }
    return response.status >= 200 && response.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function triggerNetworkRecheck(): void {
  const seq = ++probeSequence;
  void checkReachability().then((online) => {
    if (seq === probeSequence) {
      onlineManager.setOnline(online);
    }
  });
}

/**
 * Integrates TanStack Query `onlineManager` with AppState and adaptive reachability
 * polling (every 8s while offline, 20s while online) so transitions recover promptly.
 */
export function registerNetworkStatusMonitor(): () => void {
  let active = true;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const scheduleNext = (online: boolean) => {
    if (!active) {
      return;
    }
    if (timerId) {
      clearTimeout(timerId);
    }
    timerId = setTimeout(sync, online ? 20_000 : 8_000);
  };

  const sync = () => {
    const seq = ++probeSequence;
    void checkReachability().then((online) => {
      if (!active || seq !== probeSequence) {
        return;
      }
      onlineManager.setOnline(online);
      scheduleNext(online);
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
      if (timerId) {
        clearTimeout(timerId);
      }
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }

  return () => {
    active = false;
    appStateSub.remove();
    if (timerId) {
      clearTimeout(timerId);
    }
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
