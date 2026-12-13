import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import {
  profileUpdateSchema,
  redactErrorForUser,
  type StudyNiche,
} from '@shared/security';
import {
  Button,
  Input,
  NicheSelector,
  radii,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  type ThemeMode,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import { signOutUser } from '../api/authApi';
import { useAuth } from '../context/AuthContext';
import { useMyProfile, useUpdateProfile } from '../hooks/useProfile';

interface ProfileSetupScreenProps {
  mode?: 'onboarding' | 'settings';
}

const THEME_OPTIONS: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export function ProfileSetupScreen({
  mode = 'onboarding',
}: ProfileSetupScreenProps) {
  const styles = useThemeStyles(createStyles);
  const { themeMode, resolvedTheme, setThemeMode } = useTheme();
  const isOffline = useIsOffline();
  const { userId } = useAuth();
  const {
    data: profile,
    isError: isProfileError,
    refetch: refetchProfile,
  } = useMyProfile(userId);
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

  const isDirtyRef = useRef(false);
  const hydratedStampRef = useRef<string | null>(null);

  useEffect(() => {
    if (!profile) {
      return;
    }
    const stamp = `${profile.id}:${profile.updated_at}`;
    if (isDirtyRef.current || hydratedStampRef.current === stamp) {
      return;
    }
    hydratedStampRef.current = stamp;
    setDisplayName(profile.display_name ?? '');
    setStudyNiche(profile.study_niche ?? null);
    setAvatarUrl(profile.avatar_url ?? '');
  }, [profile]);

  const handleSave = async () => {
    if (!userId || updateProfile.isPending || isOffline) {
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
      isDirtyRef.current = false;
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
    if (signingOut) {
      return;
    }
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
        <Text style={styles.title} accessibilityRole="header">
          {isOnboarding ? 'Complete your profile' : 'Profile & Privacy'}
        </Text>
        <Text style={styles.subtitle}>
          {isOnboarding
            ? 'Choose your display name and study niche to unlock StudySync rooms and AI tutoring.'
            : 'Manage what appears in public_profiles. Email and auth metadata are never exposed.'}
        </Text>
      </View>

      {isProfileError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            message="Could not sync latest profile from server."
            tone="error"
          />
          <Button
            label="Retry Profile Sync"
            variant="secondary"
            onPress={() => void refetchProfile()}
            style={styles.retryButton}
          />
        </View>
      ) : null}

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <Input
        label="Display Name"
        value={displayName}
        onChangeText={(value) => {
          isDirtyRef.current = true;
          setDisplayName(value);
        }}
        placeholder="How peers see you in study rooms"
        error={fieldErrors.display_name}
      />

      <NicheSelector
        value={studyNiche}
        onChange={(nextNiche) => {
          isDirtyRef.current = true;
          setStudyNiche(nextNiche);
        }}
        error={fieldErrors.study_niche}
      />

      <Input
        label="Avatar URL (optional)"
        value={avatarUrl}
        onChangeText={(value) => {
          isDirtyRef.current = true;
          setAvatarUrl(value);
        }}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://..."
        helperText="Must use HTTPS."
        error={fieldErrors.avatar_url}
      />

      {!isOnboarding ? (
        <View style={styles.appearanceCard}>
          <View style={styles.appearanceHeader}>
            <Text style={styles.appearanceTitle}>Appearance</Text>
            <Text style={styles.appearanceMeta}>
              {themeMode === 'system'
                ? `Following system (${resolvedTheme})`
                : `${resolvedTheme === 'dark' ? 'Dark' : 'Light'} theme`}
            </Text>
          </View>
          <View
            style={styles.themeRow}
            accessibilityRole="radiogroup"
            accessibilityLabel="App appearance theme"
          >
            {THEME_OPTIONS.map((option) => {
              const selected = themeMode === option.id;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityLabel={`${option.label} theme`}
                  accessibilityState={{ selected }}
                  onPress={() => setThemeMode(option.id)}
                  style={[
                    styles.themeChip,
                    selected && styles.themeChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.themeChipText,
                      selected && styles.themeChipTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <Button
        label={
          isOffline
            ? 'Offline — Reconnect to Save'
            : isOnboarding
              ? 'Continue to StudySync'
              : 'Save Profile'
        }
        loading={updateProfile.isPending}
        disabled={signingOut || isOffline}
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

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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
    errorBox: {
      marginBottom: spacing.sm,
    },
    retryButton: {
      marginBottom: spacing.md,
    },
    appearanceCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
    },
    appearanceHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
      gap: spacing.sm,
    },
    appearanceTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    appearanceMeta: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    themeRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    themeChip: {
      flex: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.sm,
    },
    themeChipSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
    },
    themeChipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    themeChipTextSelected: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    signOutButton: {
      marginTop: spacing.md,
    },
  });
