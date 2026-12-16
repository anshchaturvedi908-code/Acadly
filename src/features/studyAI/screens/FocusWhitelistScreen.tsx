import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { useAuth } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { redactErrorForUser } from '@shared/security';
import {
  Button,
  hairline,
  PressableScale,
  radii,
  Screen,
  spacing,
  StatusBanner,
  tabularNums,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import {
  useFocusPreferences,
  useUpdateFocusPreferences,
} from '../hooks/useStudyAI';
import { ESSENTIAL_APPS } from '../native/FocusModeBridge';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'FocusWhitelist'>;

const LOCKED_APPS = ESSENTIAL_APPS.filter((app) => app.locked);
const OPTIONAL_APPS = ESSENTIAL_APPS.filter((app) => !app.locked);

export function FocusWhitelistScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const isOffline = useIsOffline();
  const { userId } = useAuth();
  const { data: prefs } = useFocusPreferences(userId);
  const updatePrefs = useUpdateFocusPreferences(userId);

  const [selectedApps, setSelectedApps] = useState<string[]>([
    'phone',
    'messages',
    'calculator',
    'emergency',
  ]);
  const [strictMode, setStrictMode] = useState(true);
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);

  const hydratedSnapshotRef = useRef<{
    stamp: string;
    apps: string[];
    strict: boolean;
  } | null>(null);

  useEffect(() => {
    if (!prefs) {
      return;
    }
    const prev = hydratedSnapshotRef.current;
    if (prev?.stamp === prefs.updated_at) {
      return;
    }
    const isDirty =
      prev !== null &&
      (strictMode !== prev.strict ||
        JSON.stringify([...selectedApps].sort()) !==
          JSON.stringify([...prev.apps].sort()));
    if (isDirty) {
      return;
    }
    hydratedSnapshotRef.current = {
      stamp: prefs.updated_at,
      apps: prefs.whitelisted_apps,
      strict: prefs.strict_mode_enabled,
    };
    setSelectedApps(prefs.whitelisted_apps);
    setStrictMode(prefs.strict_mode_enabled);
  }, [prefs, selectedApps, strictMode]);

  const toggleApp = (id: string, locked?: boolean) => {
    if (locked) {
      return;
    }
    setSelectedApps((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = async () => {
    if (!userId || updatePrefs.isPending || isOffline) {
      return;
    }
    setBanner(null);
    try {
      const saved = await updatePrefs.mutateAsync({
        whitelistedApps: selectedApps,
        strictModeEnabled: strictMode,
      });
      hydratedSnapshotRef.current = {
        stamp: saved.updated_at,
        apps: saved.whitelisted_apps,
        strict: saved.strict_mode_enabled,
      };
      setBanner({
        tone: 'success',
        message: 'Focus Mode whitelist updated.',
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(err),
      });
    }
  };

  const goBackSafe = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('StudyAISetup');
    }
  };

  const enabledOptionalCount = OPTIONAL_APPS.filter((app) =>
    selectedApps.includes(app.id),
  ).length;

  return (
    <Screen>
      {/* Obsidian Focus Whitelist Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View
            style={[
              styles.heroStatusPill,
              strictMode ? styles.heroStatusArmed : styles.heroStatusPaused,
            ]}
          >
            <View
              style={[
                styles.heroDot,
                strictMode ? styles.heroDotArmed : styles.heroDotPaused,
              ]}
            />
            <Text
              style={[
                styles.heroStatusText,
                strictMode
                  ? styles.heroStatusTextArmed
                  : styles.heroStatusTextPaused,
              ]}
            >
              {strictMode ? 'Strict Shield Armed' : 'Strict Mode Paused'}
            </Text>
          </View>

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={goBackSafe}
            scaleTo={0.95}
            style={styles.heroBackPill}
          >
            <Text style={styles.heroBackText}>Back</Text>
          </PressableScale>
        </View>

        <View style={styles.heroCopy}>
          <Text style={styles.heroTitle} accessibilityRole="header">
            Allowed Apps
          </Text>
          <Text style={styles.heroSubtitle}>
            Utilities enabled below stay reachable while your Focus Shield
            blocks distractions.
          </Text>
        </View>

        <View style={styles.heroBentoRow}>
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Policy</Text>
            <Text
              style={[
                styles.heroBentoValue,
                strictMode && styles.heroBentoAccent,
              ]}
            >
              {strictMode ? 'Strict' : 'Relaxed'}
            </Text>
          </View>
          <View style={styles.heroBentoDivider} />
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Essentials</Text>
            <Text style={[styles.heroBentoValue, tabularNums]}>
              {LOCKED_APPS.length}
            </Text>
          </View>
          <View style={styles.heroBentoDivider} />
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Optional</Text>
            <Text style={[styles.heroBentoAccent, tabularNums]}>
              {enabledOptionalCount}/{OPTIONAL_APPS.length}
            </Text>
          </View>
        </View>
      </View>

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <Text style={styles.sectionEyebrow}>RESTRICTION POLICY</Text>
      <View style={styles.card}>
        <PressableScale
          accessibilityRole="switch"
          accessibilityLabel="Strict App Blocking"
          accessibilityState={{ checked: strictMode }}
          onPress={() => setStrictMode((prev) => !prev)}
          scaleTo={0.99}
          style={styles.toggleRow}
        >
          <View style={styles.rowTextWrap}>
            <Text style={styles.rowLabel}>Strict App Blocking</Text>
            <Text style={styles.rowDescription}>
              Automatically shield non-whitelisted apps while the focus timer
              runs.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Strict App Blocking"
            value={strictMode}
            onValueChange={setStrictMode}
            trackColor={{ false: colors.switchTrackOff, true: colors.primary }}
            thumbColor={colors.switchThumb}
          />
        </PressableScale>
      </View>

      <Text style={styles.sectionEyebrow}>EMERGENCY ESSENTIALS</Text>
      <View style={styles.card}>
        {LOCKED_APPS.map((app, index) => (
          <View key={app.id}>
            {index > 0 ? <View style={styles.hairline} /> : null}
            <View style={styles.lockedRow}>
              <View style={styles.rowTextWrap}>
                <Text style={styles.rowLabel}>{app.label}</Text>
                <Text style={styles.rowDescription}>{app.description}</Text>
              </View>
              <View style={styles.lockedBadge}>
                <Text style={styles.lockedBadgeText}>Always On</Text>
              </View>
            </View>
          </View>
        ))}
      </View>

      <Text style={styles.sectionEyebrow}>OPTIONAL UTILITIES</Text>
      <View style={styles.card}>
        {OPTIONAL_APPS.map((app, index) => {
          const enabled = selectedApps.includes(app.id);
          return (
            <View key={app.id}>
              {index > 0 ? <View style={styles.hairline} /> : null}
              <PressableScale
                accessibilityRole="switch"
                accessibilityLabel={`Allow ${app.label}`}
                accessibilityState={{ checked: enabled }}
                onPress={() => toggleApp(app.id, app.locked)}
                scaleTo={0.99}
                style={styles.toggleRow}
              >
                <View style={styles.rowTextWrap}>
                  <Text style={styles.rowLabel}>{app.label}</Text>
                  <Text style={styles.rowDescription}>{app.description}</Text>
                </View>
                <Switch
                  accessibilityLabel={`Allow ${app.label}`}
                  value={enabled}
                  onValueChange={() => toggleApp(app.id, app.locked)}
                  trackColor={{
                    false: colors.switchTrackOff,
                    true: colors.primary,
                  }}
                  thumbColor={colors.switchThumb}
                />
              </PressableScale>
            </View>
          );
        })}
      </View>

      <View style={styles.actions}>
        <Button
          label={isOffline ? 'Offline · Reconnect to Save' : 'Save Whitelist'}
          loading={updatePrefs.isPending}
          disabled={isOffline}
          onPress={() => void handleSave()}
        />

        <Button
          label="Manage OS Permissions"
          variant="secondary"
          onPress={() => navigation.navigate('FocusPermissions')}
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
    heroStatusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: radii.pill,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    heroStatusArmed: {
      backgroundColor: colors.videoTileSageBg,
      borderColor: colors.videoTileSageBorder,
    },
    heroStatusPaused: {
      backgroundColor: colors.videoTileWarmBg,
      borderColor: colors.videoTileWarmBorder,
    },
    heroDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    heroDotArmed: {
      backgroundColor: colors.timerCardAccent,
    },
    heroDotPaused: {
      backgroundColor: colors.videoTileAccentWarm,
    },
    heroStatusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    heroStatusTextArmed: {
      color: colors.timerCardAccent,
    },
    heroStatusTextPaused: {
      color: colors.videoTileAccentWarm,
    },
    heroBackPill: {
      minHeight: 34,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroBackText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    heroCopy: {
      gap: 4,
    },
    heroTitle: {
      ...typography.title,
      fontSize: 23,
      color: colors.timerCardText,
    },
    heroSubtitle: {
      fontSize: 13,
      lineHeight: 19,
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
      fontSize: 15,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    heroBentoAccent: {
      fontSize: 15,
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
    card: {
      ...hairline.card(colors),
      marginBottom: spacing.lg,
      overflow: 'hidden',
    },
    hairline: {
      ...hairline.divider(colors),
    },
    lockedRow: {
      minHeight: 60,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.md,
      backgroundColor: colors.surfaceMuted,
    },
    lockedBadge: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    lockedBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    toggleRow: {
      minHeight: 60,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.md,
    },
    rowTextWrap: {
      flex: 1,
      gap: 2,
    },
    rowLabel: {
      ...typography.subheading,
      fontSize: 15,
      color: colors.text,
    },
    rowDescription: {
      ...typography.caption,
      color: colors.textSecondary,
      lineHeight: 17,
      fontWeight: '400',
    },
    actions: {
      gap: spacing.sm,
    },
  });