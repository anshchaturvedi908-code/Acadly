import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, type TextInput, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import { redactErrorForUser, signInSchema } from '@shared/security';
import {
  Button,
  hairline,
  Input,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  ThemeToggleBar,
  typography,
  useThemeStyles,
} from '@shared/ui';

import { signInWithEmail } from '../api/authApi';
import { AuthHeader } from '../components/AuthHeader';
import { OAuthButtons } from '../components/OAuthButtons';
import { useAuth } from '../context/AuthContext';
import type { AuthStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;

export function SignInScreen({ navigation }: Props) {
  const styles = useThemeStyles(createStyles);
  const isOffline = useIsOffline();
  const { authError, clearAuthError } = useAuth();
  const passwordInputRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authError) {
      setBannerError(authError);
      clearAuthError();
    }
  }, [authError, clearAuthError]);

  const handleSignIn = async () => {
    if (submitting || isOffline) {
      return;
    }

    setBannerError(null);
    const parsed = signInSchema.safeParse({ email, password });

    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'email' && !nextErrors.email) {
          nextErrors.email = issue.message;
        }
        if (key === 'password' && !nextErrors.password) {
          nextErrors.password = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      await signInWithEmail(parsed.data);
    } catch (error) {
      setBannerError(redactErrorForUser(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <AuthHeader
        title="Sign in to your studio"
        subtitle="Jump back into focus timers, live study tables, and daily wellbeing logs."
      />

      {bannerError ? <StatusBanner message={bannerError} tone="error" /> : null}

      <View style={styles.formCard}>
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordInputRef.current?.focus()}
          placeholder="you@example.com"
          error={fieldErrors.email}
        />

        <Input
          ref={passwordInputRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoComplete="password"
          textContentType="password"
          returnKeyType="done"
          onSubmitEditing={() => void handleSignIn()}
          placeholder="Enter your password"
          labelActionLabel={showPassword ? 'Hide' : 'Show'}
          onLabelActionPress={() => setShowPassword((prev) => !prev)}
          error={fieldErrors.password}
          containerStyle={styles.passwordInput}
        />

        <View style={styles.forgotRow}>
          <Pressable
            accessibilityRole="button"
            disabled={submitting}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            onPress={() => navigation.navigate('ForgotPassword')}
          >
            <Text style={styles.forgotText}>Forgot password?</Text>
          </Pressable>
        </View>

        <Button
          label={isOffline ? 'Offline · Reconnect to Sign In' : 'Sign In'}
          loading={submitting}
          disabled={isOffline}
          onPress={() => void handleSignIn()}
        />

        <OAuthButtons disabled={submitting} onError={setBannerError} />
      </View>

      <View style={styles.footerCard}>
        <Text style={styles.footerText}>New to StudySync?</Text>
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={() => navigation.navigate('SignUp')}
        >
          <Text style={styles.footerLink}>Create an account</Text>
        </Pressable>
      </View>

      <ThemeToggleBar compact />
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
    passwordInput: {
      marginBottom: spacing.sm,
    },
    forgotRow: {
      alignItems: 'flex-end',
      marginBottom: spacing.lg,
    },
    forgotText: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primaryText,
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