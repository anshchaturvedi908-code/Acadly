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
          subtitle="Peers only see your display name, study track, and avatar."
        />
      ) : (
        /* Obsidian Studio Profile Hero Card */
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroTagPill}>
              <View style={styles.heroLiveDot} />
              <Text style={styles.heroTagText}>Studio Profile</Text>
            </View>
            <View style={styles.heroPrivacyPill}>
              <Text style={styles.heroPrivacyText}>Email Private</Text>
            </View>
          </View>

          <View style={styles.heroIdentityRow}>
            <View style={styles.heroAvatarHalo}>
              {safeStripAvatarUrl ? (
                <Image
                  source={{ uri: safeStripAvatarUrl }}
                  style={styles.heroAvatarImage}
                  resizeMode="cover"
                  onError={() => setStripImageFailed(true)}
                />
              ) : (
                <View style={styles.heroMonogramCircle}>
                  <Text style={styles.heroMonogramText}>{avatarInitial}</Text>
                </View>
              )}
            </View>

            <View style={styles.heroIdentityMeta}>
              <Text
                style={styles.heroName}
                accessibilityRole="header"
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {resolvedName}
              </Text>
              <Text style={styles.heroSubcopy}>
                Account preferences & live room identity
              </Text>
            </View>
          </View>

          <View style={styles.heroBentoRow}>
            <View style={styles.heroBentoItem}>
              <Text style={styles.heroBentoLabel}>Track</Text>
              <Text
                style={styles.heroBentoAccent}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {studyNiche ?? 'Unset'}
              </Text>
            </View>
            <View style={styles.heroBentoDivider} />
            <View style={styles.heroBentoItem}>
              <Text style={styles.heroBentoLabel}>Wellbeing</Text>
              <Text style={styles.heroBentoValue}>Encrypted</Text>
            </View>
            <View style={styles.heroBentoDivider} />
            <View style={styles.heroBentoItem}>
              <Text style={styles.heroBentoLabel}>Visibility</Text>
              <Text style={styles.heroBentoValue}>Room Peers</Text>
            </View>
          </View>
        </View>
      )}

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

      <Text style={styles.sectionEyebrow}>PUBLIC IDENTITY</Text>
      <View style={styles.groupCard}>
        <View style={styles.groupSection}>
          <ProfilePhotoPicker
            avatarUrl={currentAvatarUrl}
            displayName={displayName}
            isUploading={photoBusy}
            disabled={
              !userId || updateProfile.isPending || signingOut || isOffline
            }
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

      <Text style={styles.sectionEyebrow}>STUDY TRACK</Text>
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

      <Text style={styles.sectionEyebrow}>STUDIO APPEARANCE</Text>
      <View style={[styles.groupCard, styles.groupSection]}>
        <ThemeToggleBar embedded />
      </View>

      {!isOnboarding ? (
        <>
          <Text style={styles.sectionEyebrow}>PRIVACY & DATA</Text>
          <View style={styles.groupCard}>
            <View style={styles.settingsRow}>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Public profile fields</Text>
                <Text style={styles.rowSubtitle}>
                  Display name, study track, and profile photo
                </Text>
              </View>
              <View style={styles.mutedPill}>
                <Text style={styles.mutedPillText}>Room Peers</Text>
              </View>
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
    heroCard: {
      backgroundColor: colors.timerCard,
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
      borderRadius: 22,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      gap: spacing.md,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    heroTagPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    heroLiveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.timerCardAccent,
    },
    heroTagText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    heroPrivacyPill: {
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    heroPrivacyText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroIdentityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    heroAvatarHalo: {
      padding: 3,
      borderRadius: 32,
      borderWidth: 1.5,
      borderColor: colors.videoTileSageBorder,
      backgroundColor: colors.videoTileSageBg,
    },
    heroMonogramCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: colors.videoTileAvatarBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroAvatarImage: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: colors.videoTileAvatarBg,
    },
    heroMonogramText: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroIdentityMeta: {
      flex: 1,
      gap: 2,
    },
    heroName: {
      ...typography.title,
      fontSize: 21,
      lineHeight: 26,
      color: colors.timerCardText,
    },
    heroSubcopy: {
      fontSize: 12.5,
      lineHeight: 18,
      color: colors.timerCardLabel,
    },
    heroBentoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: colors.timerCardBorder,
      paddingTop: spacing.md,
    },
    heroBentoItem: {
      flex: 1,
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 4,
    },
    heroBentoDivider: {
      width: 1,
      height: 26,
      backgroundColor: colors.timerCardBorder,
    },
    heroBentoLabel: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.timerCardLabel,
    },
    heroBentoValue: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    heroBentoAccent: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    sectionEyebrow: {
      fontSize: 11,
      lineHeight: 15,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.textSecondary,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    groupCard: {
      ...hairline.card(colors),
      marginBottom: spacing.lg,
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
    mutedPill: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    mutedPillText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    statusPill: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    statusPillText: {
      fontSize: 11,
      fontWeight: '700',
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