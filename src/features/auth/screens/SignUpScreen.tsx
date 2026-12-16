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
  radii,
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
        subtitle="Your email stays private. Peers only see your display name, study track, and avatar."
      />

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      {pendingConfirmationEmail ? (
        <View style={styles.pendingCard}>
          <View style={styles.pendingBadge}>
            <View style={styles.pendingDot} />
            <Text style={styles.pendingBadgeText}>VERIFICATION SENT</Text>
          </View>

          <Text style={styles.pendingTitle}>Confirm your email address</Text>
          <Text style={styles.pendingText}>
            We sent a link to{' '}
            <Text style={styles.pendingEmail}>{pendingConfirmationEmail}</Text>.
            Check your inbox or spam folder, then sign in once verified.
          </Text>

          <View style={styles.pendingActions}>
            <Button
              label="Go to Sign In"
              onPress={() => navigation.navigate('SignIn')}
            />
            <Button
              label="Resend Confirmation Email"
              variant="secondary"
              loading={resending}
              disabled={isOffline}
              onPress={() => void handleResendConfirmation()}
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
        </View>
      ) : (
        <View style={styles.formCard}>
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
            containerStyle={styles.passwordField}
          />

          <View style={styles.formDivider} />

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

      <View style={styles.footerCard}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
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
    formCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.md,
    },
    passwordField: {
      marginBottom: spacing.md,
    },
    formDivider: {
      ...hairline.divider(colors),
      marginBottom: spacing.lg,
    },
    pendingCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.md,
      gap: spacing.sm,
    },
    pendingBadge: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    pendingDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.primaryText,
    },
    pendingBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: colors.primaryText,
    },
    pendingTitle: {
      ...typography.heading,
      color: colors.text,
    },
    pendingText: {
      ...typography.body,
      color: colors.textSecondary,
      marginBottom: spacing.xs,
    },
    pendingEmail: {
      fontWeight: '700',
      color: colors.text,
    },
    pendingActions: {
      gap: spacing.sm,
      marginTop: spacing.xs,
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