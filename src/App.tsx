import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavigationTheme,
} from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '@features/auth';
import {
  queryClient,
  registerNetworkStatusMonitor,
  registerQueryFocusManager,
  registerSupabaseAppStateRefresh,
} from '@shared/api';
import { FeatureErrorBoundary, ThemeProvider, useTheme } from '@shared/ui';

import { navigationLinking, navigationRef } from './navigation/linking';
import { RootNavigator } from './navigation/RootNavigator';

function AppShell() {
  const { isDark, colors } = useTheme();

  const navigationTheme = useMemo<NavigationTheme>(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: isDark,
      colors: {
        ...base.colors,
        primary: colors.primaryText,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
        notification: colors.danger,
      },
    };
  }, [colors, isDark]);

  return (
    <FeatureErrorBoundary
      featureName="StudySync"
      onReset={() => void queryClient.invalidateQueries()}
    >
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <NavigationContainer
            ref={navigationRef}
            linking={navigationLinking}
            theme={navigationTheme}
          >
            <StatusBar style={isDark ? 'light' : 'dark'} />
            <RootNavigator />
          </NavigationContainer>
        </AuthProvider>
      </QueryClientProvider>
    </FeatureErrorBoundary>
  );
}

export default function App() {
  useEffect(() => {
    const unregisterSupabase = registerSupabaseAppStateRefresh();
    const unregisterFocus = registerQueryFocusManager();
    const unregisterNetwork = registerNetworkStatusMonitor();
    return () => {
      unregisterSupabase();
      unregisterFocus();
      unregisterNetwork();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
