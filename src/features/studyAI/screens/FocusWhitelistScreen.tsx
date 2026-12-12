import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { useAuth } from '@features/auth';
import { redactErrorForUser } from '@shared/security';
import { Button, colors, radii, Screen, spacing, StatusBanner } from '@shared/ui';

import {
  useFocusPreferences,
  useUpdateFocusPreferences,
} from '../hooks/useStudyAI';
import { ESSENTIAL_APPS } from '../native/FocusModeBridge';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'FocusWhitelist'>;

export function FocusWhitelistScreen({ navigation }: Props) {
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

  useEffect(() => {
    if (!prefs) {
      return;
    }
    setSelectedApps(prefs.whitelisted_apps);
    setStrictMode(prefs.strict_mode_enabled);
  }, [prefs]);

  const toggleApp = (id: string, locked?: boolean) => {
    if (locked) {
      return;
    }
    setSelectedApps((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = async () => {
    setBanner(null);
    try {
      await updatePrefs.mutateAsync({
        whitelistedApps: selectedApps,
        strictModeEnabled: strictMode,
      });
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

  return (
    <Screen>
      <Text style={styles.title}>Allowed Apps in Focus Mode</Text>
      <Text style={styles.subtitle}>
        Only essential utilities selected below remain accessible during an
        active study session. All other apps trigger an immediate redirect.
      </Text>

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.appLabel}>Strict App Blocking</Text>
            <Text style={styles.appDescription}>
              Automatically enforce OS-level app restriction whenever you start
              a Study AI timer.
            </Text>
          </View>
          <Switch
            value={strictMode}
            onValueChange={setStrictMode}
            trackColor={{ true: colors.primary }}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Essential Whitelist</Text>
        {ESSENTIAL_APPS.map((app) => {
          const enabled = app.locked || selectedApps.includes(app.id);
          return (
            <View key={app.id} style={styles.appRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.appLabel}>{app.label}</Text>
                <Text style={styles.appDescription}>{app.description}</Text>
              </View>
              <Switch
                value={enabled}
                disabled={app.locked}
                onValueChange={() => toggleApp(app.id, app.locked)}
                trackColor={{ true: colors.primary }}
              />
            </View>
          );
        })}
      </View>

      <Button
        label="Save Whitelist"
        loading={updatePrefs.isPending}
        onPress={() => void handleSave()}
        style={styles.saveButton}
      />

      <Button
        label="Manage OS Permissions"
        variant="secondary"
        onPress={() => navigation.navigate('FocusPermissions')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 25,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  switchTextWrap: {
    flex: 1,
  },
  appLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  appDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
    marginTop: 2,
  },
  saveButton: {
    marginBottom: spacing.sm,
  },
});
