import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';

import { Button, colors, radii, Screen, spacing, StatusBanner } from '@shared/ui';

import {
  FocusModeBridge,
  type FocusPermissionStatus,
  isNativeFocusBridgeAvailable,
} from '../native/FocusModeBridge';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'FocusPermissions'>;

export function FocusPermissionsScreen({ navigation }: Props) {
  const [status, setStatus] = useState<FocusPermissionStatus>({
    usageStatsGranted: false,
    overlayGranted: false,
    familyControlsAuthorized: false,
  });
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await FocusModeBridge.getPermissionStatus();
      setStatus(next);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to check permissions',
      );
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    const sub = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') {
        void refreshStatus();
      }
    });
    return () => sub.remove();
  }, [refreshStatus]);

  const isAndroid = Platform.OS === 'android';
  const allGranted = isAndroid
    ? status.usageStatsGranted && status.overlayGranted
    : status.familyControlsAuthorized;

  return (
    <Screen>
      <Text style={styles.title}>Focus Mode Permissions</Text>
      <Text style={styles.subtitle}>
        To block distracting apps while your study timer is running, StudySync
        requests OS-level permission. We never read screen content or log
        keystrokes.
      </Text>

      {!isNativeFocusBridgeAvailable ? (
        <StatusBanner
          message="Native Focus Mode bridge requires a custom development build (npx expo prebuild). You can preview the onboarding flow here."
          tone="error"
        />
      ) : null}

      {error ? <StatusBanner message={error} tone="error" /> : null}

      {isAndroid ? (
        <>
          <View style={styles.card}>
            <View style={styles.rowHeader}>
              <Text style={styles.cardTitle}>1. App Usage Access</Text>
              <Text
                style={[
                  styles.badge,
                  status.usageStatsGranted
                    ? styles.badgeGranted
                    : styles.badgePending,
                ]}
              >
                {status.usageStatsGranted ? 'Granted' : 'Required'}
              </Text>
            </View>
            <Text style={styles.cardBody}>
              Uses Android UsageStatsManager only during an active timer to
              detect when you open a non-whitelisted app.
            </Text>
            <Button
              label={
                status.usageStatsGranted
                  ? 'Usage Access Granted'
                  : 'Open Usage Access Settings'
              }
              variant={status.usageStatsGranted ? 'secondary' : 'primary'}
              onPress={() => void FocusModeBridge.requestUsageStatsPermission()}
            />
          </View>

          <View style={styles.card}>
            <View style={styles.rowHeader}>
              <Text style={styles.cardTitle}>2. Display Over Other Apps</Text>
              <Text
                style={[
                  styles.badge,
                  status.overlayGranted
                    ? styles.badgeGranted
                    : styles.badgePending,
                ]}
              >
                {status.overlayGranted ? 'Granted' : 'Required'}
              </Text>
            </View>
            <Text style={styles.cardBody}>
              Uses SYSTEM_ALERT_WINDOW to show a brief focus reminder and bring
              you right back to your study session.
            </Text>
            <Button
              label={
                status.overlayGranted
                  ? 'Overlay Permission Granted'
                  : 'Open Overlay Settings'
              }
              variant={status.overlayGranted ? 'secondary' : 'primary'}
              onPress={() => void FocusModeBridge.requestOverlayPermission()}
            />
          </View>
        </>
      ) : (
        <View style={styles.card}>
          <View style={styles.rowHeader}>
            <Text style={styles.cardTitle}>Apple Screen Time Shield</Text>
            <Text
              style={[
                styles.badge,
                status.familyControlsAuthorized
                  ? styles.badgeGranted
                  : styles.badgePending,
              ]}
            >
              {status.familyControlsAuthorized ? 'Authorized' : 'Required'}
            </Text>
          </View>
          <Text style={styles.cardBody}>
            Uses Apple FamilyControls &amp; ManagedSettings to shield
            distracting apps natively during your study timer while keeping
            whitelisted essentials available.
          </Text>
          <Button
            label={
              status.familyControlsAuthorized
                ? 'Screen Time Authorized'
                : 'Authorize FamilyControls'
            }
            variant={status.familyControlsAuthorized ? 'secondary' : 'primary'}
            onPress={() =>
              void FocusModeBridge.requestFamilyControlsAuthorization().then(() =>
                refreshStatus(),
              )
            }
          />
        </View>
      )}

      <Button
        label="Refresh Permission Status"
        variant="secondary"
        onPress={() => void refreshStatus()}
        style={styles.buttonSpacing}
      />

      <Button
        label={allGranted ? 'Done — Ready to Focus' : 'Back to Study Setup'}
        variant={allGranted ? 'primary' : 'ghost'}
        onPress={() => navigation.goBack()}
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
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    flex: 1,
  },
  badge: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  badgeGranted: {
    backgroundColor: colors.successSoft,
    color: colors.success,
  },
  badgePending: {
    backgroundColor: colors.primarySoft,
    color: colors.primary,
  },
  cardBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  buttonSpacing: {
    marginBottom: spacing.sm,
  },
});
