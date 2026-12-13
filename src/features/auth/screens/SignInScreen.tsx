import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, type TextInput, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import { redactErrorForUser, signInSchema } from '@shared/security';
import {
  Button,
  Input,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  useThemeStyles,
} from '@shared/ui';

import { signInWithEmail } from '../api/authApi';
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
      <View style={styles.header}>
        <Text style={styles.brand}>StudySync</Text>
        <Text style={styles.title} accessibilityRole="header">
          Welcome back
        </Text>
        <Text style={styles.subtitle}>
          Sign in to access your study rooms, AI tutor, and wellbeing tracker.
        </Text>
      </View>

      {bannerError ? <StatusBanner message={bannerError} tone="error" /> : null}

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
        error={fieldErrors.password}
      />

      <Button
        label={showPassword ? 'Hide Password' : 'Show Password'}
        variant="ghost"
        onPress={() => setShowPassword((prev) => !prev)}
        style={styles.togglePasswordButton}
      />

      <Button
        label={isOffline ? 'Offline — Reconnect to Sign In' : 'Sign In'}
        loading={submitting}
        disabled={isOffline}
        onPress={() => void handleSignIn()}
      />

      <Button
        label="Forgot password?"
        variant="ghost"
        disabled={submitting}
        onPress={() => navigation.navigate('ForgotPassword')}
        style={styles.forgotButton}
      />

      <OAuthButtons disabled={submitting} onError={setBannerError} />

      <View style={styles.footer}>
        <Text style={styles.footerText}>New to StudySync?</Text>
        <Button
          label="Create an account"
          variant="ghost"
          disabled={submitting}
          onPress={() => navigation.navigate('SignUp')}
        />
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    header: {
      marginTop: spacing.lg,
      marginBottom: spacing.xl,
    },
    brand: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      marginBottom: spacing.xs,
    },
    title: {
      fontSize: 28,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    subtitle: {
      fontSize: 15,
      lineHeight: 22,
      color: colors.textSecondary,
    },
    togglePasswordButton: {
      alignSelf: 'flex-end',
      minHeight: 44,
      marginTop: -spacing.sm,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.sm,
    },
    forgotButton: {
      marginTop: spacing.xs,
    },
    footer: {
      marginTop: spacing.xl,
      alignItems: 'center',
    },
    footerText: {
      fontSize: 14,
      color: colors.textSecondary,
    },
  });
