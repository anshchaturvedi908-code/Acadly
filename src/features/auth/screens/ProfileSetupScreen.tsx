import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  profileUpdateSchema,
  redactErrorForUser,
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

import { signOutUser } from '../api/authApi';
import { useAuth } from '../context/AuthContext';
import { useMyProfile, useUpdateProfile } from '../hooks/useProfile';

interface ProfileSetupScreenProps {
  mode?: 'onboarding' | 'settings';
}

export function ProfileSetupScreen({
  mode = 'onboarding',
}: ProfileSetupScreenProps) {
  const { userId } = useAuth();
  const { data: profile } = useMyProfile(userId);
  const updateProfile = useUpdateProfile(userId ?? '');

  const [displayName, setDisplayName] = useState('');
  const [studyNiche, setStudyNiche] = useState<StudyNiche | null>(null);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    display_name?: string;
    study_niche?: string;
    avatar_url?: string;
  }>({});
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!profile) {
      return;
    }
    setDisplayName(profile.display_name ?? '');
    setStudyNiche(profile.study_niche ?? null);
    setAvatarUrl(profile.avatar_url ?? '');
  }, [profile]);

  const handleSave = async () => {
    if (!userId) {
      return;
    }

    setBanner(null);
    const parsed = profileUpdateSchema.safeParse({
      display_name: displayName,
      study_niche: studyNiche,
      avatar_url: avatarUrl.trim().length > 0 ? avatarUrl.trim() : null,
    });

    if (!parsed.success) {
      const nextErrors: {
        display_name?: string;
        study_niche?: string;
        avatar_url?: string;
      } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof typeof nextErrors;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    try {
      await updateProfile.mutateAsync(parsed.data);
      if (mode === 'settings') {
        setBanner({
          tone: 'success',
          message: 'Profile updated.',
        });
      }
    } catch (error) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(error),
      });
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
    } catch (error) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(error),
      });
    } finally {
      setSigningOut(false);
    }
  };

  const isOnboarding = mode === 'onboarding';

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>
          {isOnboarding ? 'Complete your profile' : 'Profile & Privacy'}
        </Text>
        <Text style={styles.subtitle}>
          {isOnboarding
            ? 'Choose your display name and study niche to unlock StudySync rooms and AI tutoring.'
            : 'Manage what appears in public_profiles. Email and auth metadata are never exposed.'}
        </Text>
      </View>

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <Input
        label="Display Name"
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="How peers see you in study rooms"
        error={fieldErrors.display_name}
      />

      <NicheSelector
        value={studyNiche}
        onChange={setStudyNiche}
        error={fieldErrors.study_niche}
      />

      <Input
        label="Avatar URL (optional)"
        value={avatarUrl}
        onChangeText={setAvatarUrl}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://..."
        helperText="Must use HTTPS."
        error={fieldErrors.avatar_url}
      />

      <Button
        label={isOnboarding ? 'Continue to StudySync' : 'Save Profile'}
        loading={updateProfile.isPending}
        disabled={signingOut}
        onPress={() => void handleSave()}
      />

      <Button
        label="Sign Out"
        variant="secondary"
        loading={signingOut}
        disabled={updateProfile.isPending}
        onPress={() => void handleSignOut()}
        style={styles.signOutButton}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.md,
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
  signOutButton: {
    marginTop: spacing.md,
  },
});
