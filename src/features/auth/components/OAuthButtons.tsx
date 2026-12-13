import React, { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import { redactErrorForUser } from '@shared/security';
import { Button, spacing, type ThemeColors, useThemeStyles } from '@shared/ui';

import {
  type OAuthProvider,
  signInWithOAuthProvider,
} from '../api/authApi';

interface OAuthButtonsProps {
  disabled?: boolean;
  onError: (message: string) => void;
}

export function OAuthButtons({ disabled = false, onError }: OAuthButtonsProps) {
  const styles = useThemeStyles(createStyles);
  const isOffline = useIsOffline();
  const [activeProvider, setActiveProvider] = useState<OAuthProvider | null>(
    null,
  );

  const handleOAuth = async (provider: OAuthProvider) => {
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
        <Text style={styles.dividerText}>or continue with</Text>
        <View style={styles.dividerLine} />
      </View>

      <Button
        label="Continue with Google"
        variant="secondary"
        loading={activeProvider === 'google'}
        disabled={busy}
        onPress={() => void handleOAuth('google')}
        style={styles.button}
      />

      {Platform.OS === 'ios' ? (
        <Button
          label="Continue with Apple"
          variant="secondary"
          loading={activeProvider === 'apple'}
          disabled={busy}
          onPress={() => void handleOAuth('apple')}
        />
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
      marginBottom: spacing.lg,
    },
    dividerLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.border,
    },
    dividerText: {
      marginHorizontal: spacing.md,
      fontSize: 12,
      fontWeight: '500',
      color: colors.textMuted,
      textTransform: 'uppercase',
    },
    button: {
      marginBottom: spacing.sm,
    },
  });
