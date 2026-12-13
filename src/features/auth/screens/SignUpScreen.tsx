import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useRef, useState } from 'react';
import { StyleSheet, Text, type TextInput, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import {
  redactErrorForUser,
  signUpSchema,
  type StudyNiche,
} from '@shared/security';
import {
  Button,
  Input,
  NicheSelector,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  useThemeStyles,
} from '@shared/ui';

import { resendConfirmationEmail, signUpWithEmail } from '../api/authApi';
import { OAuthButtons } from '../components/OAuthButtons';
import type { AuthStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

interface FieldErrors {
  displayName?: string;
  email?: string;
  password?: string;
  studyNiche?: string;
}

export function SignUpScreen({ navigation }: Props) {
  const styles = useThemeStyles(createStyles);
  const isOffline = useIsOffline();
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [studyNiche, setStudyNiche] = useState<StudyNiche | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<
    string | null
  >(null);
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  const handleSignUp = async () => {
    if (submitting || isOffline) {
      return;
    }

    setBanner(null);
    const parsed = signUpSchema.safeParse({
      displayName,
      email,
      password,
      studyNiche,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await signUpWithEmail(parsed.data);
      setPassword('');
      if (result.requiresEmailConfirmation) {
        setPendingConfirmationEmail(parsed.data.email);
        setBanner({
          tone: 'success',
          message:
            'Account created! Check your email for a confirmation link before signing in.',
        });
      }
    } catch (error) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(error),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!pendingConfirmationEmail || resending || isOffline) {
      return;
    }
    setResending(true);
    try {
      await resendConfirmationEmail(pendingConfirmationEmail);
      setBanner({
        tone: 'success',
        message: `Confirmation email re-sent to ${pendingConfirmationEmail}.`,
      });
    } catch (error) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(error),
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Create your account
        </Text>
        <Text style={styles.subtitle}>
          Only your display name, study niche, and avatar are shared with peers.
          Your email stays strictly private.
        </Text>
      </View>

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      {pendingConfirmationEmail ? (
        <Button
          label="Resend Confirmation Email"
          variant="secondary"
          loading={resending}
          disabled={isOffline}
          onPress={() => void handleResendConfirmation()}
          style={styles.resendButton}
        />
      ) : null}

      <Input
        label="Display Name"
        value={displayName}
        onChangeText={setDisplayName}
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        placeholder="e.g. Aarav Sharma"
        error={fieldErrors.displayName}
      />

      <Input
        ref={emailRef}
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        placeholder="you@example.com"
        helperText="Private — never exposed in public_profiles or peer APIs."
        error={fieldErrors.email}
      />

      <Input
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!showPassword}
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="At least 8 chars with letters & numbers"
        error={fieldErrors.password}
      />

      <Button
        label={showPassword ? 'Hide Password' : 'Show Password'}
        variant="ghost"
        onPress={() => setShowPassword((prev) => !prev)}
        style={styles.togglePasswordButton}
      />

      <NicheSelector
        value={studyNiche}
        onChange={setStudyNiche}
        error={fieldErrors.studyNiche}
      />

      <Button
        label={isOffline ? 'Offline — Reconnect to Sign Up' : 'Create Account'}
        loading={submitting}
        disabled={isOffline}
        onPress={() => void handleSignUp()}
      />

      <OAuthButtons
        disabled={submitting}
        onError={(message) => setBanner({ tone: 'error', message })}
      />

      <View style={styles.footer}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <Button
          label="Sign In"
          variant="ghost"
          disabled={submitting}
          onPress={() => navigation.navigate('SignIn')}
        />
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    header: {
      marginTop: spacing.sm,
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
    resendButton: {
      marginBottom: spacing.lg,
    },
    togglePasswordButton: {
      alignSelf: 'flex-end',
      minHeight: 44,
      marginTop: -spacing.sm,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.sm,
    },
    footer: {
      marginTop: spacing.lg,
      alignItems: 'center',
    },
    footerText: {
      fontSize: 14,
      color: colors.textSecondary,
    },
  });
