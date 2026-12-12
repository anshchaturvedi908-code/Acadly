import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { redactErrorForUser, updatePasswordSchema } from '@shared/security';
import {
  Button,
  colors,
  Input,
  Screen,
  spacing,
  StatusBanner,
} from '@shared/ui';

import { signOutUser, updateUserPassword } from '../api/authApi';
import { useAuth } from '../context/AuthContext';

export function UpdatePasswordScreen() {
  const { clearPasswordRecovery } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleUpdate = async () => {
    setBannerError(null);
    const parsed = updatePasswordSchema.safeParse({
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: { password?: string; confirmPassword?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'password' && !nextErrors.password) {
          nextErrors.password = issue.message;
        }
        if (key === 'confirmPassword' && !nextErrors.confirmPassword) {
          nextErrors.confirmPassword = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await updateUserPassword(parsed.data);
      clearPasswordRecovery();
    } catch (error) {
      setBannerError(redactErrorForUser(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>Choose a new password</Text>
        <Text style={styles.subtitle}>
          Complete your password reset before accessing protected routes.
        </Text>
      </View>

      {bannerError ? <StatusBanner message={bannerError} tone="error" /> : null}

      <Input
        label="New Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="At least 8 chars with letters & numbers"
        error={fieldErrors.password}
      />

      <Input
        label="Confirm New Password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="Re-enter your new password"
        error={fieldErrors.confirmPassword}
      />

      <Button
        label="Update Password"
        loading={submitting}
        onPress={() => void handleUpdate()}
      />

      <Button
        label="Cancel & Sign Out"
        variant="ghost"
        disabled={submitting}
        onPress={() => void signOutUser()}
        style={styles.cancelButton}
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
  cancelButton: {
    marginTop: spacing.md,
  },
});
