import React, { useRef, useState } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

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
import { AuthHeader } from '../components/AuthHeader';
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
      // Never trap user in recovery screen if network is offline or recovery token expired
      clearPasswordRecovery();
      setSigningOut(false);
    }
  };

  return (
    <Screen>
      <AuthHeader
        title="Set a new password"
        subtitle="Choose a new password with letters and numbers before returning to your sessions."
      />

      {bannerError ? <StatusBanner message={bannerError} tone="error" /> : null}

      <View style={styles.form}>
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
          labelActionLabel={showPasswords ? 'Hide' : 'Show'}
          onLabelActionPress={() => setShowPasswords((prev) => !prev)}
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
          label={
            isOffline ? 'Offline · Reconnect to Update' : 'Update Password'
          }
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
      </View>
    </Screen>
  );
}

const createStyles = (_colors: ThemeColors) =>
  StyleSheet.create({
    form: {
      gap: spacing.xs,
    },
    cancelButton: {
      marginTop: spacing.sm,
    },
  });
