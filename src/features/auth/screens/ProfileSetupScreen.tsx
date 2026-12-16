import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useIsOffline } from '@shared/api';
import {
  isHttpsUrl,
  profileUpdateSchema,
  redactErrorForUser,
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
  ThemeToggleBar,
  typography,
  useThemeStyles,
} from '@shared/ui';

import { signOutUser } from '../api/authApi';
import { AuthHeader } from '../components/AuthHeader';
import { ProfilePhotoPicker } from '../components/ProfilePhotoPicker';
import { useAuth } from '../context/AuthContext';
import {
  useMyProfile,
  useRemoveAvatar,
  useUpdateProfile,
  useUploadAvatar,
} from '../hooks/useProfile';

interface ProfileSetupScreenProps {
  mode?: 'onboarding' | 'settings';
}

export function ProfileSetupScreen({
  mode = 'onboarding',
}: ProfileSetupScreenProps) {
  const styles = useThemeStyles(createStyles);
  const isOffline = useIsOffline();
  const { userId } = useAuth();
  const {
    data: profile,
    isError: isProfileError,
    refetch: refetchProfile,
  } = useMyProfile(userId);
  const updateProfile = useUpdateProfile(userId ?? '');
  const uploadAvatar = useUploadAvatar(userId);
  const removeAvatar = useRemoveAvatar(userId);

  const [displayName, setDisplayName] = useState('');
  const [studyNiche, setStudyNiche] = useState<StudyNiche | null>(null);
  const [stripImageFailed, setStripImageFailed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    display_name?: string;
    study_niche?: string;
  }>({});
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const hydratedValuesRef = useRef<{
    stamp: string;
    displayName: string;
    studyNiche: StudyNiche | null;
  } | null>(null);

  useEffect(() => {
    setStripImageFailed(false);
  }, [profile?.avatar_url]);

  useEffect(() => {
    if (!profile) {
      return;
    }
    const stamp = `${profile.id}:${profile.updated_at}`;
    const prev = hydratedValuesRef.current;
    const hasUnsavedChanges =
      prev !== null &&
      prev.stamp.startsWith(`${profile.id}:`) &&
      (displayName !== prev.displayName || studyNiche !== prev.studyNiche);

    if (hasUnsavedChanges || prev?.stamp === stamp) {
      return;
    }

    const nextDisplayName = profile.display_name ?? '';
    const nextNiche = profile.study_niche ?? null;
    hydratedValuesRef.current = {
      stamp,
      displayName: nextDisplayName,
      studyNiche: nextNiche,
    };
    setDisplayName(nextDisplayName);
    setStudyNiche(nextNiche);
  }, [displayName, profile, studyNiche]);

  const photoBusy = uploadAvatar.isPending || removeAvatar.isPending;

  const handleSave = async () => {
    if (!userId || updateProfile.isPending || photoBusy || isOffline) {
      return;
    }

    setBanner(null);
    const parsed = profileUpdateSchema.safeParse({
      display_name: displayName,
      study_niche: studyNiche,
    });

    if (!parsed.success) {
      const nextErrors: {
        display_name?: string;
        study_niche?: string;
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
      const saved = await updateProfile.mutateAsync(parsed.data);
      hydratedValuesRef.current = {
        stamp: `${saved.id}:${saved.updated_at}`,
        displayName: saved.display_name ?? '',
        studyNiche: saved.study_niche ?? null,
      };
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
  const resolvedName = displayName.trim() || 'StudySync Member';
  const avatarInitial = resolvedName.slice(0, 1).toUpperCase();
  const currentAvatarUrl = profile?.avatar_url ?? null;
  const safeStripAvatarUrl =
    !stripImageFailed && isHttpsUrl(currentAvatarUrl)
      ? currentAvatarUrl.trim()
      : null;

  return (
    <Screen>
      {isOnboarding ? (
        <AuthHeader
          compactTop
          title="Set up your studio profile"
          subtitle="Peers only see your display name, study niche, and avatar."
        />
      ) : (
        <View style={styles.settingsHeader}>
          <Text style={styles.settingsTitle} accessibilityRole="header">
            Profile & Privacy
          </Text>
          <Text style={styles.settingsSubtitle}>
            Account preferences and public room identity.
          </Text>
        </View>
      )}

      {!isOnboarding ? (
        <View style={styles.identityStrip}>
          {safeStripAvatarUrl ? (
            <Image
              source={{ uri: safeStripAvatarUrl }}
              style={styles.stripAvatarImage}
              resizeMode="cover"
              onError={() => setStripImageFailed(true)}
            />
          ) : (
            <View style={styles.monogramCircle}>
              <Text style={styles.monogramText}>{avatarInitial}</Text>
            </View>
          )}
          <View style={styles.identityMeta}>
            <Text
              style={styles.identityName}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {resolvedName}
            </Text>
            <Text style={styles.identityNote}>
              Public profile · Email kept private
            </Text>
          </View>
          {studyNiche ? (
            <View style={styles.nichePill}>
              <Text style={styles.nichePillText}>{studyNiche}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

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

      <Text style={styles.sectionHeading}>Public Identity</Text>
      <View style={styles.groupCard}>
        <View style={styles.groupSection}>
          <ProfilePhotoPicker
            avatarUrl={currentAvatarUrl}
            displayName={displayName}
            isUploading={photoBusy}
            disabled={!userId || updateProfile.isPending || signingOut || isOffline}
            onBeforeAction={() => setBanner(null)}
            onSelectPhoto={async ({ fileUri, mimeType }) => {
              await uploadAvatar.mutateAsync({ fileUri, mimeType });
            }}
            onRemovePhoto={async () => {
              await removeAvatar.mutateAsync();
            }}
            onSuccessMessage={(message) =>
              setBanner({
                tone: 'success',
                message,
              })
            }
          />
        </View>
        <View style={styles.hairline} />
        <View style={styles.groupSection}>
          <Input
            label="Display Name"
            value={displayName}
            onChangeText={setDisplayName}
            returnKeyType="done"
            onSubmitEditing={() => void handleSave()}
            placeholder="How peers see you in study rooms"
            error={fieldErrors.display_name}
            containerStyle={styles.groupedInput}
          />
        </View>
      </View>

      <Text style={styles.sectionHeading}>Study Niche</Text>
      <View style={styles.groupCard}>
        <View style={styles.nicheIntroRow}>
          <Text style={styles.rowTitle}>Peer Matchmaking Track</Text>
          <Text style={styles.rowSubtitle}>
            Groups match learners who share the exact track selected below.
          </Text>
        </View>
        <View style={styles.hairline} />
        <View style={styles.groupSection}>
          <NicheSelector
            variant="grid"
            hideLabel
            value={studyNiche}
            onChange={setStudyNiche}
            error={fieldErrors.study_niche}
          />
        </View>
      </View>

      <Text style={styles.sectionHeading}>Studio Appearance</Text>
      <View style={[styles.groupCard, styles.groupSection]}>
        <ThemeToggleBar embedded />
      </View>

      {!isOnboarding ? (
        <>
          <Text style={styles.sectionHeading}>Privacy & Data</Text>
          <View style={styles.groupCard}>
            <View style={styles.settingsRow}>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Public profile fields</Text>
                <Text style={styles.rowSubtitle}>
                  Display name, study niche, and profile photo
                </Text>
              </View>
              <Text style={styles.rowValue}>Room Peers</Text>
            </View>

            <View style={styles.hairline} />

            <View style={styles.settingsRow}>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Email & auth metadata</Text>
                <Text style={styles.rowSubtitle}>
                  Excluded from peer tables and room views
                </Text>
              </View>
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>Private</Text>
              </View>
            </View>

            <View style={styles.hairline} />

            <View style={styles.settingsRow}>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Wellbeing entries</Text>
                <Text style={styles.rowSubtitle}>
                  Stored under strict per-owner access controls
                </Text>
              </View>
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>Owner Only</Text>
              </View>
            </View>
          </View>
        </>
      ) : null}

      <View style={styles.actionsBlock}>
        <Button
          label={
            isOffline
              ? 'Offline · Reconnect to Save'
              : isOnboarding
                ? 'Continue to StudySync'
                : 'Save Profile'
          }
          loading={updateProfile.isPending}
          disabled={signingOut || photoBusy || isOffline}
          onPress={() => void handleSave()}
        />

        <Button
          label="Sign Out"
          variant="secondary"
          loading={signingOut}
          disabled={updateProfile.isPending || photoBusy}
          onPress={() => void handleSignOut()}
        />
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    settingsHeader: {
      marginTop: spacing.xs,
      marginBottom: spacing.lg,
    },
    settingsTitle: {
      ...typography.title,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    settingsSubtitle: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
    },
    identityStrip: {
      ...hairline.card(colors),
      flexDirection: 'row',
      alignItems: 'center',
      padding: spacing.lg,
      marginBottom: spacing.xl,
      gap: spacing.md,
    },
    monogramCircle: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stripAvatarImage: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    monogramText: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.primaryText,
    },
    identityMeta: {
      flex: 1,
      gap: 2,
    },
    identityName: {
      ...typography.subheading,
      color: colors.text,
    },
    identityNote: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    nichePill: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    nichePillText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.text,
    },
    sectionHeading: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textSecondary,
      letterSpacing: 0.4,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    groupCard: {
      ...hairline.card(colors),
      marginBottom: spacing.xl,
      overflow: 'hidden',
    },
    groupSection: {
      padding: spacing.lg,
    },
    groupedInput: {
      marginBottom: 0,
    },
    hairline: {
      ...hairline.divider(colors),
    },
    nicheIntroRow: {
      minHeight: 52,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: 2,
    },
    settingsRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.md,
    },
    rowCopy: {
      flex: 1,
      gap: 2,
    },
    rowTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    rowSubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    rowValue: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    statusPill: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    statusPillText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.primaryText,
    },
    errorBox: {
      marginBottom: spacing.sm,
    },
    retryButton: {
      marginBottom: spacing.md,
    },
    actionsBlock: {
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
  });
