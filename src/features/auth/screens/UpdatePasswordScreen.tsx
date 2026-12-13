import React, { useRef, useState } from 'react';
import { StyleSheet, Text, type TextInput, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import { redactErrorForUser, updatePasswordSchema } from '@shared/security';
import {
  Button,
  Input,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  useThemeStyles,
} from '@shared/ui';

import { signOutUser, updateUserPassword } from '../api/authApi';
import { useAuth } from '../context/AuthContext';

export function UpdatePasswordScreen() {
  const styles = useThemeStyles(createStyles);
  const isOffline = useIsOffline();
  const { clearPasswordRecovery } = useAuth();
  const confirmRef = useRef<TextInput>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleUpdate = async () => {
    if (submitting || isOffline) {
      return;
    }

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

  const handleCancelAndSignOut = async () => {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    setBannerError(null);
    try {
      await signOutUser();
    } catch (error) {
      setBannerError(redactErrorForUser(error));
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Choose a new password
        </Text>
        <Text style={styles.subtitle}>
          Complete your password reset before accessing protected routes.
        </Text>
      </View>

      {bannerError ? <StatusBanner message={bannerError} tone="error" /> : null}

      <Input
        label="New Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!showPasswords}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
        placeholder="At least 8 chars with letters & numbers"
        error={fieldErrors.password}
      />

      <Input
        ref={confirmRef}
        label="Confirm New Password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry={!showPasswords}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={() => void handleUpdate()}
        placeholder="Re-enter your new password"
        error={fieldErrors.confirmPassword}
      />

      <Button
        label={showPasswords ? 'Hide Passwords' : 'Show Passwords'}
        variant="ghost"
        onPress={() => setShowPasswords((prev) => !prev)}
        style={styles.togglePasswordButton}
      />

      <Button
        label={isOffline ? 'Offline — Reconnect to Update' : 'Update Password'}
        loading={submitting}
        disabled={isOffline || signingOut}
        onPress={() => void handleUpdate()}
      />

      <Button
        label="Cancel & Sign Out"
        variant="ghost"
        loading={signingOut}
        disabled={submitting}
        onPress={() => void handleCancelAndSignOut()}
        style={styles.cancelButton}
      />
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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
    togglePasswordButton: {
      alignSelf: 'flex-end',
      minHeight: 44,
      marginTop: -spacing.sm,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.sm,
    },
    cancelButton: {
      marginTop: spacing.md,
    },
  });
