import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  ProfileSetupScreen,
  UpdatePasswordScreen,
  useAuth,
  useMyProfile,
} from '@features/auth';
import { colors } from '@shared/ui';

import { AuthNavigator } from './AuthNavigator';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireCompleteProfile?: boolean;
}

/**
 * Route-level auth guard for protected screens.
 * Enforces an active Supabase session, completed password recovery, and
 * (by default) a completed profile before rendering protected content.
 */
export function ProtectedRoute({
  children,
  requireCompleteProfile = true,
}: ProtectedRouteProps) {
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

  if (
    requireCompleteProfile &&
    (!profile?.display_name || !profile?.study_niche)
  ) {
    return <ProfileSetupScreen mode="onboarding" />;
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
