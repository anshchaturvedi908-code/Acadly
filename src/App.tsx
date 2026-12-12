import { NavigationContainer } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '@features/auth';
import {
  queryClient,
  registerNetworkStatusMonitor,
  registerQueryFocusManager,
  registerSupabaseAppStateRefresh,
} from '@shared/api';
import { FeatureErrorBoundary } from '@shared/ui';

import { navigationLinking } from './navigation/linking';
import { RootNavigator } from './navigation/RootNavigator';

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
      <FeatureErrorBoundary featureName="StudySync">
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <NavigationContainer linking={navigationLinking}>
              <StatusBar style="dark" />
              <RootNavigator />
            </NavigationContainer>
          </AuthProvider>
        </QueryClientProvider>
      </FeatureErrorBoundary>
    </SafeAreaProvider>
  );
}
