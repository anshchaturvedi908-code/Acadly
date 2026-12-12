import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  redactErrorForUser,
  signUpSchema,
  type StudyNiche,
} from '@shared/security';
import {
  Button,
  colors,
  Input,
  NicheSelector,
  Screen,
  spacing,
  StatusBanner,
} from '@shared/ui';

import { signUpWithEmail } from '../api/authApi';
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
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studyNiche, setStudyNiche] = useState<StudyNiche | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSignUp = async () => {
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

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.subtitle}>
          Only your display name, study niche, and avatar are shared with peers.
          Your email stays strictly private.
        </Text>
      </View>

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <Input
        label="Display Name"
        value={displayName}
        onChangeText={setDisplayName}
        autoCapitalize="words"
        placeholder="e.g. Aarav Sharma"
        error={fieldErrors.displayName}
      />

      <Input
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder="you@example.com"
        helperText="Private — never exposed in public_profiles or peer APIs."
        error={fieldErrors.email}
      />

      <Input
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="At least 8 chars with letters & numbers"
        error={fieldErrors.password}
      />

      <NicheSelector
        value={studyNiche}
        onChange={setStudyNiche}
        error={fieldErrors.studyNiche}
      />

      <Button
        label="Create Account"
        loading={submitting}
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

const styles = StyleSheet.create({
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
  footer: {
    marginTop: spacing.lg,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
});
