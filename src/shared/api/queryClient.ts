import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, type AppStateStatus, Platform } from 'react-native';

function shouldRetryRequest(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) {
    return false;
  }

  if (error && typeof error === 'object') {
    if ('status' in error) {
      const status = Number((error as { status: unknown }).status);
      // Do not retry client, auth, or RLS errors
      if (status >= 400 && status < 500) {
        return false;
      }
    }

    // Supabase PostgrestError shapes carry SQLSTATE/PGRST `code` instead of numeric `.status`
    if ('code' in error && typeof (error as { code: unknown }).code === 'string') {
      const code = (error as { code: string }).code;
      if (
        code.startsWith('PGRST') ||
        code.startsWith('22') ||
        code.startsWith('23') ||
        code.startsWith('42')
      ) {
        return false;
      }
    }
  }

  return true;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes: minimizes redundant network calls
      gcTime: 30 * 60 * 1000, // 30 minutes cache retention
      retry: shouldRetryRequest,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
    },
  },
});

/**
 * Integrates TanStack Query focusManager with React Native AppState.
 */
export function registerQueryFocusManager(): () => void {
  if (Platform.OS === 'web') {
    return () => {};
  }

  const onAppStateChange = (status: AppStateStatus) => {
    focusManager.setFocused(status === 'active');
  };

  const subscription = AppState.addEventListener('change', onAppStateChange);
  return () => {
    subscription.remove();
  };
}
