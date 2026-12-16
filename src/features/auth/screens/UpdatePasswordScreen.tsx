import React, { useRef, useState } from 'react';
import { StyleSheet, Text, type TextInput, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import { redactErrorForUser, updatePasswordSchema } from '@shared/security';
import {
  Button,
  hairline,
  Input,
  radii,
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

  const hasMinLength = password.length >= 8;
  const hasLetterAndNumber = /[A-Za-z]/.test(password) && /\d/.test(password);
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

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
        compactTop
        title="Set a new password"
        subtitle="Choose a strong password with letters and numbers before returning to your studio."
      />

      {bannerError ? <StatusBanner message={bannerError} tone="error" /> : null}

      <View style={styles.formCard}>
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
          containerStyle={styles.confirmInput}
        />

        {/* Real-time visual password checklist chips */}
        <View style={styles.rulesRow}>
          <View style={[styles.rulePill, hasMinLength && styles.rulePillMet]}>
            <View style={[styles.ruleDot, hasMinLength && styles.ruleDotMet]} />
            <Text
              style={[styles.ruleText, hasMinLength && styles.ruleTextMet]}
            >
              8+ chars
            </Text>
          </View>
          <View
            style={[styles.rulePill, hasLetterAndNumber && styles.rulePillMet]}
          >
            <View
              style={[styles.ruleDot, hasLetterAndNumber && styles.ruleDotMet]}
            />
            <Text
              style={[
                styles.ruleText,
                hasLetterAndNumber && styles.ruleTextMet,
              ]}
            >
              Letters &amp; numbers
            </Text>
          </View>
          <View
            style={[styles.rulePill, passwordsMatch && styles.rulePillMet]}
          >
            <View
              style={[styles.ruleDot, passwordsMatch && styles.ruleDotMet]}
            />
            <Text
              style={[styles.ruleText, passwordsMatch && styles.ruleTextMet]}
            >
              Matches
            </Text>
          </View>
        </View>

        <View style={styles.actions}>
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
            variant="secondary"
            loading={signingOut}
            disabled={submitting}
            onPress={() => void handleCancelAndSignOut()}
          />
        </View>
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
    confirmInput: {
      marginBottom: spacing.md,
    },
    rulesRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.lg,
    },
    rulePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
    },
    rulePillMet: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    ruleDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.textMuted,
    },
    ruleDotMet: {
      backgroundColor: colors.successText,
    },
    ruleText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    ruleTextMet: {
      color: colors.successText,
      fontWeight: '700',
    },
    actions: {
      gap: spacing.sm,
    },
  });