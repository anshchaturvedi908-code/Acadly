import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  ProfileSetupScreen,
  UpdatePasswordScreen,
  useAuth,
  useMyProfile,
} from '@features/auth';
import { colors } from '@shared/ui';

import { AppNavigator } from './AppNavigator';
import { AuthNavigator } from './AuthNavigator';
import { ProtectedRoute } from './ProtectedRoute';

export function RootNavigator() {
  const { isInitialized, isAuthenticated, isPasswordRecovery, userId } =
    useAuth();
  const { data: profile, isLoading: isProfileLoading } = useMyProfile(userId);

  if (!isInitialized || (isAuthenticated && isProfileLoading)) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!isAuthenticated || !userId) {
    return <AuthNavigator />;
  }

  if (isPasswordRecovery) {
    return <UpdatePasswordScreen />;
  }

  const isProfileComplete = Boolean(
    profile?.display_name && profile?.study_niche,
  );

  if (!isProfileComplete) {
    return <ProfileSetupScreen mode="onboarding" />;
  }

  return (
    <ProtectedRoute>
      <AppNavigator />
    </ProtectedRoute>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
