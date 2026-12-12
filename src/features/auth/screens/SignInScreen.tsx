import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { redactErrorForUser, signInSchema } from '@shared/security';
import {
  Button,
  colors,
  Input,
  Screen,
  spacing,
  StatusBanner,
} from '@shared/ui';

import { signInWithEmail } from '../api/authApi';
import { OAuthButtons } from '../components/OAuthButtons';
import type { AuthStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;

export function SignInScreen({ navigation }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSignIn = async () => {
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
        <Text style={styles.title}>Welcome back</Text>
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
        placeholder="you@example.com"
        error={fieldErrors.email}
      />

      <Input
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        textContentType="password"
        placeholder="Enter your password"
        error={fieldErrors.password}
      />

      <Button
        label="Sign In"
        loading={submitting}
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

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },
  brand: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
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
