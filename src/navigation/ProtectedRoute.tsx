import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import {
  ProfileSetupScreen,
  signOutUser,
  UpdatePasswordScreen,
  useAuth,
  useMyProfile,
} from '@features/auth';
import {
  Button,
  hairline,
  radii,
  SkeletonBox,
  spacing,
  StatusBanner,
  type ThemeColors,
  typography,
  useThemeStyles,
} from '@shared/ui';

import { AuthNavigator } from './AuthNavigator';
import { replayPendingDeepLink } from './linking';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireCompleteProfile?: boolean;
}

/**
 * Route-level auth guard for protected screens.
 * Enforces an active Supabase session, replays saved deep links post-login,
 * surfaces profile load and deep-link errors cleanly, and validates recovery
 * and onboarding completeness.
 */
export function ProtectedRoute({
  children,
  requireCompleteProfile = true,
}: ProtectedRouteProps) {
  const insets = useSafeAreaInsets();
  const styles = useThemeStyles(createStyles);
  const {
    isInitialized,
    isAuthenticated,
    isPasswordRecovery,
    userId,
    authError,
    pendingDeepLinkUrl,
    clearAuthError,
    clearPendingDeepLink,
  } = useAuth();
  const {
    data: profile,
    isLoading: isProfileLoading,
    isError: isProfileError,
    refetch: refetchProfile,
  } = useMyProfile(userId);

  const profileComplete = Boolean(
    profile?.display_name && profile?.study_niche,
  );
  const canRenderApp =
    isInitialized &&
    isAuthenticated &&
    !isPasswordRecovery &&
    (!requireCompleteProfile || profileComplete);

  useEffect(() => {
    if (!canRenderApp || !pendingDeepLinkUrl) {
      return;
    }
    const timer = setTimeout(() => {
      if (replayPendingDeepLink(pendingDeepLinkUrl)) {
        clearPendingDeepLink();
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [canRenderApp, clearPendingDeepLink, pendingDeepLinkUrl]);

  if (!isInitialized || (isAuthenticated && isProfileLoading)) {
    return (
      <SafeAreaView
        style={styles.loadingSafeArea}
        edges={['top', 'left', 'right']}
        accessibilityLabel="Loading StudySync"
      >
        <View style={styles.loadingContainer}>
          <SkeletonBox width={96} height={14} borderRadius={radii.pill} />
          <SkeletonBox width="62%" height={28} borderRadius={radii.sm} />
          <View style={styles.loadingCard}>
            <SkeletonBox width="45%" height={18} borderRadius={radii.sm} />
            <SkeletonBox width="90%" height={14} borderRadius={radii.sm} />
            <SkeletonBox width="100%" height={48} borderRadius={radii.md} />
          </View>
        </View>
      </SafeAreaView>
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
      <SafeAreaView style={styles.loadingSafeArea}>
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
      </SafeAreaView>
    );
  }

  if (requireCompleteProfile && !profileComplete) {
    return <ProfileSetupScreen mode="onboarding" />;
  }

  return (
    <>
      {authError ? (
        <View
          style={[
            styles.globalAuthErrorWrap,
            { paddingTop: Math.max(insets.top + spacing.sm, spacing.xl) },
          ]}
        >
          <StatusBanner message={authError} tone="error" />
          <Button
            label="Dismiss"
            variant="ghost"
            onPress={clearAuthError}
            style={styles.dismissBtn}
          />
        </View>
      ) : null}
      {children}
    </>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    loadingSafeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    loadingContainer: {
      flex: 1,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.xl,
      gap: spacing.lg,
    },
    loadingCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      gap: spacing.md,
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
      ...hairline.card(colors),
      padding: spacing.xl,
    },
    errorTitle: {
      ...typography.heading,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    errorBody: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    retryButton: {
      marginBottom: spacing.sm,
    },
    globalAuthErrorWrap: {
      backgroundColor: colors.background,
      paddingHorizontal: spacing.lg,
    },
    dismissBtn: {
      alignSelf: 'flex-end',
      minHeight: 44,
      marginTop: -spacing.md,
      marginBottom: spacing.xs,
    },
  });
