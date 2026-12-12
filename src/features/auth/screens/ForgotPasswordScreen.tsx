import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { forgotPasswordSchema, redactErrorForUser } from '@shared/security';
import {
  Button,
  colors,
  Input,
  Screen,
  spacing,
  StatusBanner,
} from '@shared/ui';

import { requestPasswordReset } from '../api/authApi';
import type { AuthStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export function ForgotPasswordScreen({ navigation }: Props) {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleReset = async () => {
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
      <View style={styles.header}>
        <Text style={styles.title}>Reset your password</Text>
        <Text style={styles.subtitle}>
          Enter your account email and we will send a secure deep-link to set a
          new password.
        </Text>
      </View>

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <Input
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder="you@example.com"
        error={emailError}
      />

      <Button
        label="Send Reset Link"
        loading={submitting}
        onPress={() => void handleReset()}
      />

      <Button
        label="Back to Sign In"
        variant="ghost"
        disabled={submitting}
        onPress={() => navigation.navigate('SignIn')}
        style={styles.backButton}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  backButton: {
    marginTop: spacing.md,
  },
});
