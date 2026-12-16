import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';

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
  useThemeStyles,
} from '@shared/ui';

import {
  FocusModeBridge,
  type FocusPermissionStatus,
  isNativeFocusBridgeAvailable,
} from '../native/FocusModeBridge';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'FocusPermissions'>;

interface PermissionStepRowProps {
  stepNumber: string;
  title: string;
  description: string;
  granted: boolean;
  actionLabel: string;
  onAction: () => void;
  styles: ReturnType<typeof createStyles>;
}

function PermissionStepRow({
  stepNumber,
  title,
  description,
  granted,
  actionLabel,
  onAction,
  styles,
}: PermissionStepRowProps) {
  return (
    <View style={styles.stepRow}>
      <View style={styles.stepTop}>
        <View style={[styles.stepIndex, granted && styles.stepIndexGranted]}>
          <Text
            style={[
              styles.stepIndexText,
              tabularNums,
              granted && styles.stepIndexTextGranted,
            ]}
          >
            {stepNumber}
          </Text>
        </View>

        <View style={styles.stepCopy}>
          <View style={styles.stepTitleRow}>
            <Text style={styles.stepTitle}>{title}</Text>
            <View
              style={[
                styles.statusBadge,
                granted ? styles.badgeGranted : styles.badgePending,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  granted ? styles.badgeTextGranted : styles.badgeTextPending,
                ]}
              >
                {granted ? 'Granted' : 'Action Needed'}
              </Text>
            </View>
          </View>
          <Text style={styles.stepBody}>{description}</Text>
        </View>
      </View>

      {!granted ? (
        <View style={styles.stepActionRow}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onPress={onAction}
            style={styles.actionPill}
          >
            <Text style={styles.actionPillText}>{actionLabel}</Text>
          </PressableScale>
        </View>
      ) : null}
    </View>
  );
}

export function FocusPermissionsScreen({ navigation }: Props) {
  const styles = useThemeStyles(createStyles);
  const [status, setStatus] = useState<FocusPermissionStatus>({
    usageStatsGranted: false,
    overlayGranted: false,
    notificationsGranted: true,
    familyControlsAuthorized: false,
  });
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await FocusModeBridge.getPermissionStatus();
      setStatus(next);
      setError(null);
    } catch (err) {
      setError(redactErrorForUser(err));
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

  const handleOpenUsageSettings = async () => {
    setError(null);
    try {
      await FocusModeBridge.requestUsageStatsPermission();
    } catch (err) {
      setError(redactErrorForUser(err));
    }
  };

  const handleOpenOverlaySettings = async () => {
    setError(null);
    try {
      await FocusModeBridge.requestOverlayPermission();
    } catch (err) {
      setError(redactErrorForUser(err));
    }
  };

  const handleRequestNotifications = async () => {
    setError(null);
    try {
      await FocusModeBridge.requestNotificationPermission();
      await refreshStatus();
    } catch (err) {
      setError(redactErrorForUser(err));
    }
  };

  const handleRequestFamilyControls = async () => {
    setError(null);
    try {
      await FocusModeBridge.requestFamilyControlsAuthorization();
      await refreshStatus();
    } catch (err) {
      setError(redactErrorForUser(err));
    }
  };

  const goBackSafe = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('StudyAISetup');
    }
  };

  const isAndroid = Platform.OS === 'android';
  const notificationsGranted = status.notificationsGranted ?? true;
  const allGranted = isAndroid
    ? status.usageStatsGranted && status.overlayGranted && notificationsGranted
    : status.familyControlsAuthorized;

  return (
    <Screen>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title} accessibilityRole="header">
            Focus Permissions
          </Text>
          <Text style={styles.subtitle}>
            Required only during active study timers. Screen content and
            keystrokes are never read.
          </Text>
        </View>
        <Button label="Back" variant="ghost" onPress={goBackSafe} />
      </View>

      {!isNativeFocusBridgeAvailable ? (
        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>Development Preview Mode</Text>
          <Text style={styles.noticeText}>
            Native Focus Shield checks activate automatically in a compiled
            mobile build.
          </Text>
        </View>
      ) : null}

      {error ? <StatusBanner message={error} tone="error" /> : null}

      <Text style={styles.sectionLabel}>
        {isAndroid ? 'Android Checklist' : 'Apple Screen Time Checklist'}
      </Text>

      <View style={styles.checklistCard}>
        {isAndroid ? (
          <>
            <PermissionStepRow
              stepNumber="1"
              title="App Usage Access"
              description="Detects launches of non-whitelisted apps during your countdown."
              granted={status.usageStatsGranted}
              actionLabel="Open Usage Access"
              onAction={() => void handleOpenUsageSettings()}
              styles={styles}
            />
            <View style={styles.hairline} />
            <PermissionStepRow
              stepNumber="2"
              title="Display Over Other Apps"
              description="Returns you smoothly to your study canvas if distracted."
              granted={status.overlayGranted}
              actionLabel="Enable Overlay"
              onAction={() => void handleOpenOverlaySettings()}
              styles={styles}
            />
            <View style={styles.hairline} />
            <PermissionStepRow
              stepNumber="3"
              title="Focus Notification"
              description="Keeps timer monitoring reliable in the background."
              granted={notificationsGranted}
              actionLabel="Allow Notifications"
              onAction={() => void handleRequestNotifications()}
              styles={styles}
            />
          </>
        ) : (
          <PermissionStepRow
            stepNumber="1"
            title="Screen Time Shield"
            description="Applies Apple FamilyControls shields to distracting apps during sprints."
            granted={status.familyControlsAuthorized}
            actionLabel="Authorize Screen Time"
            onAction={() => void handleRequestFamilyControls()}
            styles={styles}
          />
        )}
      </View>

      <View style={styles.actions}>
        <Button
          label={allGranted ? 'Done · Ready to Focus' : 'Done'}
          variant={allGranted ? 'primary' : 'secondary'}
          onPress={goBackSafe}
        />
        <Button
          label="Refresh Status"
          variant="ghost"
          onPress={() => void refreshStatus()}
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
    noticeCard: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      padding: spacing.md,
      marginBottom: spacing.lg,
      gap: 2,
    },
    noticeTitle: {
      ...typography.label,
      color: colors.text,
    },
    noticeText: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    sectionLabel: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textSecondary,
      letterSpacing: 0.4,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    checklistCard: {
      ...hairline.card(colors),
      marginBottom: spacing.xl,
      overflow: 'hidden',
    },
    hairline: {
      ...hairline.divider(colors),
    },
    stepRow: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    stepTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
    },
    stepIndex: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    stepIndexGranted: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    stepIndexText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    stepIndexTextGranted: {
      color: colors.successText,
    },
    stepCopy: {
      flex: 1,
      gap: spacing.xs,
    },
    stepTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    stepTitle: {
      ...typography.subheading,
      fontSize: 15,
      color: colors.text,
      flex: 1,
    },
    statusBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      borderRadius: radii.pill,
      borderWidth: 1,
    },
    badgeGranted: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    badgePending: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: '600',
    },
    badgeTextGranted: {
      color: colors.successText,
    },
    badgeTextPending: {
      color: colors.accentText,
    },
    stepBody: {
      ...typography.caption,
      color: colors.textSecondary,
      lineHeight: 18,
      fontWeight: '400',
    },
    stepActionRow: {
      paddingLeft: 40,
      alignItems: 'flex-start',
    },
    actionPill: {
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      borderRadius: radii.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionPillText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.onPrimary,
    },
    actions: {
      gap: spacing.sm,
    },
  });
