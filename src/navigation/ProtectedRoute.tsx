import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import {
  ProfileSetupScreen,
  signOutUser,
  UpdatePasswordScreen,
  useAuth,
  useMyProfile,
} from '@features/auth';
import {
  Button,
  radii,
  spacing,
  type ThemeColors,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import { AuthNavigator } from './AuthNavigator';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireCompleteProfile?: boolean;
}

/**
 * Route-level auth guard for protected screens.
 * Enforces an active Supabase session, surfaces profile load failures with
 * Retry/Sign Out (never misrouting offline users to onboarding), validates
 * password recovery completion, and checks profile onboarding completeness.
 */
export function ProtectedRoute({
  children,
  requireCompleteProfile = true,
}: ProtectedRouteProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const { isInitialized, isAuthenticated, isPasswordRecovery, userId } =
    useAuth();
  const {
    data: profile,
    isLoading: isProfileLoading,
    isError: isProfileError,
    refetch: refetchProfile,
  } = useMyProfile(userId);

  if (!isInitialized || (isAuthenticated && isProfileLoading)) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primaryText} />
      </View>
    );
  }

  if (!isAuthenticated || !userId) {
    return <AuthNavigator />;
  }

  if (isPasswordRecovery) {
    return <UpdatePasswordScreen />;
  }

  if (isProfileError && !profile) {
    return (
      <View style={styles.errorContainer}>
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle} accessibilityRole="header">
            Unable to Load Profile
          </Text>
          <Text style={styles.errorBody}>
            Check your internet connection and retry loading your account
            profile before continuing.
          </Text>
          <Button
            label="Retry"
            onPress={() => void refetchProfile()}
            style={styles.retryButton}
          />
          <Button
            label="Sign Out"
            variant="secondary"
            onPress={() => void signOutUser()}
          />
        </View>
      </View>
    );
  }

  if (
    requireCompleteProfile &&
    (!profile?.display_name || !profile?.study_niche)
  ) {
    return <ProfileSetupScreen mode="onboarding" />;
  }

  return <>{children}</>;
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    loadingContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    errorContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      backgroundColor: colors.background,
    },
    errorCard: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.xl,
      borderWidth: 1,
      borderColor: colors.border,
    },
    errorTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    errorBody: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    retryButton: {
      marginBottom: spacing.sm,
    },
  });
