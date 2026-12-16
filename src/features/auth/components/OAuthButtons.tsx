import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useIsOffline } from '@shared/api';
import { redactErrorForUser } from '@shared/security';
import {
  PressableScale,
  radii,
  spacing,
  type ThemeColors,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import {
  fetchAuthProviderAvailability,
  type OAuthProvider,
  signInWithOAuthProvider,
} from '../api/authApi';

interface OAuthButtonsProps {
  disabled?: boolean;
  onError: (message: string) => void;
}

/**
 * Dynamically renders Google and Apple Sign-In controls only when enabled in Supabase Auth.
 */
export function OAuthButtons({ disabled = false, onError }: OAuthButtonsProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const isOffline = useIsOffline();
  const [activeProvider, setActiveProvider] = useState<OAuthProvider | null>(
    null,
  );
  const { data: providers } = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: fetchAuthProviderAvailability,
    staleTime: 5 * 60 * 1000,
  });

  const showGoogle = providers?.google === true;
  const showApple = Platform.OS === 'ios' && providers?.apple === true;

  if (!showGoogle && !showApple) {
    return null;
  }

  const handleOAuth = async (provider: OAuthProvider) => {
    if (disabled || isOffline || activeProvider !== null) {
      return;
    }
    setActiveProvider(provider);
    try {
      await signInWithOAuthProvider(provider);
    } catch (error) {
      onError(redactErrorForUser(error));
    } finally {
      setActiveProvider(null);
    }
  };

  const busy = disabled || isOffline || activeProvider !== null;

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>OR CONTINUE WITH</Text>
        <View style={styles.dividerLine} />
      </View>

      {showGoogle ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          accessibilityState={{
            disabled: busy,
            busy: activeProvider === 'google',
          }}
          disabled={busy}
          onPress={() => void handleOAuth('google')}
          scaleTo={0.97}
          style={[
            styles.oauthButton,
            styles.googleButton,
            busy && styles.disabled,
            showApple && styles.buttonGap,
          ]}
        >
          <View style={styles.oauthRow}>
            <View style={styles.leadingSlot}>
              <View style={styles.googleBadge}>
                <Text style={styles.googleGlyph}>G</Text>
              </View>
            </View>
            <Text
              style={styles.googleLabel}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {activeProvider === 'google'
                ? 'Connecting Google...'
                : 'Continue with Google'}
            </Text>
            <View style={styles.trailingSlot}>
              {activeProvider === 'google' ? (
                <ActivityIndicator size="small" color={colors.primaryText} />
              ) : null}
            </View>
          </View>
        </PressableScale>
      ) : null}

      {showApple ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Continue with Apple"
          accessibilityState={{
            disabled: busy,
            busy: activeProvider === 'apple',
          }}
          disabled={busy}
          onPress={() => void handleOAuth('apple')}
          scaleTo={0.97}
          style={[
            styles.oauthButton,
            styles.appleButton,
            busy && styles.disabled,
          ]}
        >
          <View style={styles.oauthRow}>
            <View style={styles.leadingSlot}>
              <View
                style={[styles.appleMark, { borderColor: colors.background }]}
              />
            </View>
            <Text
              style={styles.appleLabel}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {activeProvider === 'apple'
                ? 'Connecting Apple...'
                : 'Continue with Apple'}
            </Text>
            <View style={styles.trailingSlot}>
              {activeProvider === 'apple' ? (
                <ActivityIndicator size="small" color={colors.background} />
              ) : null}
            </View>
          </View>
        </PressableScale>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginTop: spacing.lg,
    },
    dividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.border,
    },
    dividerText: {
      marginHorizontal: spacing.md,
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.textMuted,
    },
    oauthButton: {
      minHeight: 50,
      borderRadius: radii.lg,
      paddingHorizontal: spacing.lg,
      justifyContent: 'center',
    },
    buttonGap: {
      marginBottom: spacing.sm,
    },
    googleButton: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    appleButton: {
      backgroundColor: colors.text,
      borderWidth: 1,
      borderColor: colors.text,
    },
    disabled: {
      opacity: 0.52,
    },
    oauthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    leadingSlot: {
      width: 26,
      alignItems: 'flex-start',
      justifyContent: 'center',
    },
    trailingSlot: {
      width: 26,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    googleBadge: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: '#4285F4',
      alignItems: 'center',
      justifyContent: 'center',
    },
    googleGlyph: {
      fontSize: 12,
      fontWeight: '700',
      color: '#4285F4',
    },
    googleLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    appleMark: {
      width: 14,
      height: 16,
      borderRadius: 5,
      borderWidth: 2,
    },
    appleLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.background,
    },
  });