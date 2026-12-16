import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import { forgotPasswordSchema, redactErrorForUser } from '@shared/security';
import {
  Button,
  hairline,
  Input,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  typography,
  useThemeStyles,
} from '@shared/ui';

import { requestPasswordReset } from '../api/authApi';
import { AuthHeader } from '../components/AuthHeader';
import { useAuth } from '../context/AuthContext';
import type { AuthStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export function ForgotPasswordScreen({ navigation }: Props) {
  const styles = useThemeStyles(createStyles);
  const isOffline = useIsOffline();
  const { authError, clearAuthError } = useAuth();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authError) {
      setBanner({ tone: 'error', message: authError });
      clearAuthError();
    }
  }, [authError, clearAuthError]);

  const handleReset = async () => {
    if (submitting || isOffline) {
      return;
    }

    setBanner(null);
    const parsed = forgotPasswordSchema.safeParse({ email });

    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? 'Enter a valid email');
      return;
    }

    setEmailError(null);
    setSubmitting(true);
    try {
      await requestPasswordReset(parsed.data);
      setBanner({
        tone: 'success',
        message:
          'If an account exists for that email, a password reset link has been sent.',
      });
    } catch (error) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(error),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <AuthHeader
        compactTop
        title="Reset your password"
        subtitle="Enter your account email and we will send a secure deep-link to set a new password."
      />

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <View style={styles.formCard}>
        <Input
          label="Account Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={() => void handleReset()}
          placeholder="you@example.com"
          helperText="Check your inbox and spam folder after requesting the link."
          error={emailError}
        />

        <Button
          label={
            isOffline ? 'Offline · Reconnect to Send Link' : 'Send Reset Link'
          }
          loading={submitting}
          disabled={isOffline}
          onPress={() => void handleReset()}
        />
      </View>

      <View style={styles.footerCard}>
        <Text style={styles.footerText}>Remembered your password?</Text>
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={() => navigation.navigate('SignIn')}
        >
          <Text style={styles.footerLink}>Back to Sign In</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    formCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.md,
    },
    footerCard: {
      ...hairline.card(colors),
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.xs,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.md,
    },
    footerText: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
    },
    footerLink: {
      ...typography.label,
      fontSize: 14,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });