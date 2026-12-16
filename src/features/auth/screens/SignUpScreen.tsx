import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, type TextInput, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import {
  redactErrorForUser,
  signUpSchema,
  type StudyNiche,
} from '@shared/security';
import {
  Button,
  hairline,
  Input,
  NicheSelector,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  typography,
  useThemeStyles,
} from '@shared/ui';

import { resendConfirmationEmail, signUpWithEmail } from '../api/authApi';
import { AuthHeader } from '../components/AuthHeader';
import { OAuthButtons } from '../components/OAuthButtons';
import { useAuth } from '../context/AuthContext';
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
  const { authError, clearAuthError } = useAuth();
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

  useEffect(() => {
    if (authError) {
      setBanner({ tone: 'error', message: authError });
      clearAuthError();
    }
  }, [authError, clearAuthError]);

  const handleEmailChange = (nextEmail: string) => {
    setEmail(nextEmail);
    if (
      pendingConfirmationEmail &&
      nextEmail.trim().toLowerCase() !== pendingConfirmationEmail
    ) {
      setPendingConfirmationEmail(null);
    }
  };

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
      if (result.requiresEmailConfirmation) {
        setPassword('');
        setPendingConfirmationEmail(parsed.data.email);
        setBanner({
          tone: 'success',
          message:
            'Account created! Check your inbox or spam folder for a confirmation link before signing in.',
        });
      }
    } catch (error) {
      const safeMsg = redactErrorForUser(error);
      setBanner({
        tone: 'error',
        message: safeMsg,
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
      <AuthHeader
        compactTop
        title="Create a studio account"
        subtitle="Your email stays private to your account. Peers only see your display name, study niche, and avatar."
      />

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      {pendingConfirmationEmail ? (
        <View style={styles.pendingCard}>
          <Text style={styles.pendingText}>
            Confirmation sent to {pendingConfirmationEmail}. Didn&apos;t receive
            it yet? Check spam or sign in once verified.
          </Text>
          <Button
            label="Resend Confirmation Email"
            variant="secondary"
            loading={resending}
            disabled={isOffline}
            onPress={() => void handleResendConfirmation()}
            style={styles.resendButton}
          />
          <Button
            label="Go to Sign In"
            onPress={() => navigation.navigate('SignIn')}
          />
          <Button
            label="Use a Different Email"
            variant="ghost"
            disabled={resending}
            onPress={() => {
              setPendingConfirmationEmail(null);
              setBanner(null);
            }}
          />
        </View>
      ) : (
        <View style={styles.form}>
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
            onChangeText={handleEmailChange}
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
            returnKeyType="done"
            onSubmitEditing={() => void handleSignUp()}
            placeholder="At least 8 chars with letters & numbers"
            labelActionLabel={showPassword ? 'Hide' : 'Show'}
            onLabelActionPress={() => setShowPassword((prev) => !prev)}
            error={fieldErrors.password}
          />

          <NicheSelector
            value={studyNiche}
            onChange={setStudyNiche}
            error={fieldErrors.studyNiche}
          />

          <Button
            label={
              isOffline ? 'Offline · Reconnect to Sign Up' : 'Create Account'
            }
            loading={submitting}
            disabled={isOffline}
            onPress={() => void handleSignUp()}
          />

          <OAuthButtons
            disabled={submitting}
            onError={(message) => setBanner({ tone: 'error', message })}
          />
        </View>
      )}

      <View style={styles.footer}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
          onPress={() => navigation.navigate('SignIn')}
        >
          <Text style={styles.footerLink}>Sign In</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    form: {
      gap: spacing.xs,
    },
    pendingCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.md,
    },
    pendingText: {
      ...typography.body,
      fontSize: 14,
      color: colors.text,
      marginBottom: spacing.md,
    },
    resendButton: {
      marginBottom: spacing.sm,
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.xl,
    },
    footerText: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
    },
    footerLink: {
      ...typography.label,
      fontSize: 14,
      color: colors.primaryText,
    },
  });
