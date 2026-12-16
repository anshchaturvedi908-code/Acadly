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

  return (
    <Screen>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title} accessibilityRole="header">
            Allowed Apps
          </Text>
          <Text style={styles.subtitle}>
            Utilities enabled below remain reachable during active study timers.
          </Text>
        </View>
        <Button label="Back" variant="ghost" onPress={goBackSafe} />
      </View>

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <Text style={styles.sectionLabel}>Restriction Policy</Text>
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

      <Text style={styles.sectionLabel}>Emergency Essentials</Text>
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

      <Text style={styles.sectionLabel}>Optional Utilities</Text>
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
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginBottom: spacing.xl,
    },
    headerCopy: {
      flex: 1,
      gap: spacing.xs,
    },
    title: {
      ...typography.title,
      color: colors.text,
    },
    subtitle: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
    },
    sectionLabel: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textSecondary,
      letterSpacing: 0.4,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    card: {
      ...hairline.card(colors),
      marginBottom: spacing.xl,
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
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    lockedBadgeText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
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
