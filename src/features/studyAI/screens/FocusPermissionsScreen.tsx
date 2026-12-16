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
            scaleTo={0.96}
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
  const totalSteps = isAndroid ? 3 : 1;
  const grantedCount = isAndroid
    ? [
        status.usageStatsGranted,
        status.overlayGranted,
        notificationsGranted,
      ].filter(Boolean).length
    : status.familyControlsAuthorized
      ? 1
      : 0;
  const allGranted = grantedCount === totalSteps;
  const readinessPct = Math.round((grantedCount / totalSteps) * 100);

  return (
    <Screen>
      {/* Obsidian Focus Shield Readiness Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View
            style={[
              styles.heroStatusPill,
              allGranted ? styles.heroStatusReady : styles.heroStatusPending,
            ]}
          >
            <View
              style={[
                styles.heroDot,
                allGranted ? styles.heroDotReady : styles.heroDotPending,
              ]}
            />
            <Text
              style={[
                styles.heroStatusText,
                allGranted
                  ? styles.heroStatusTextReady
                  : styles.heroStatusTextPending,
              ]}
            >
              {allGranted ? 'Shield Ready' : 'Setup Needed'}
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
            Focus Permissions
          </Text>
          <Text style={styles.heroSubtitle}>
            Active only during live focus timers. Screen content and keystrokes
            are never read.
          </Text>
        </View>

        <View style={styles.heroProgressWrap}>
          <View style={styles.heroProgressRow}>
            <Text style={styles.heroProgressLabel}>
              {isAndroid ? 'Android Shield Setup' : 'Screen Time Setup'}
            </Text>
            <Text style={[styles.heroProgressPct, tabularNums]}>
              {grantedCount}/{totalSteps} · {readinessPct}%
            </Text>
          </View>
          <View style={styles.heroProgressTrack}>
            <View
              style={[
                styles.heroProgressFill,
                { width: `${readinessPct}%` },
                !allGranted && styles.heroProgressFillWarm,
              ]}
            />
          </View>
        </View>
      </View>

      {!isNativeFocusBridgeAvailable ? (
        <View style={styles.noticeCard}>
          <View style={styles.noticeDot} />
          <View style={styles.noticeCopy}>
            <Text style={styles.noticeTitle}>Development Preview Mode</Text>
            <Text style={styles.noticeText}>
              Native Focus Shield checks activate automatically in a compiled
              mobile build.
            </Text>
          </View>
        </View>
      ) : null}

      {error ? <StatusBanner message={error} tone="error" /> : null}

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionEyebrow}>
          {isAndroid ? 'ANDROID CHECKLIST' : 'APPLE SCREEN TIME CHECKLIST'}
        </Text>
        <Text style={[styles.sectionMeta, tabularNums]}>
          {grantedCount}/{totalSteps} granted
        </Text>
      </View>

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
    heroStatusReady: {
      backgroundColor: colors.videoTileSageBg,
      borderColor: colors.videoTileSageBorder,
    },
    heroStatusPending: {
      backgroundColor: colors.videoTileWarmBg,
      borderColor: colors.videoTileWarmBorder,
    },
    heroDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    heroDotReady: {
      backgroundColor: colors.timerCardAccent,
    },
    heroDotPending: {
      backgroundColor: colors.videoTileAccentWarm,
    },
    heroStatusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    heroStatusTextReady: {
      color: colors.timerCardAccent,
    },
    heroStatusTextPending: {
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
    heroProgressWrap: {
      borderTopWidth: 1,
      borderTopColor: colors.timerCardBorder,
      paddingTop: spacing.md,
      gap: spacing.xs,
    },
    heroProgressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heroProgressLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.timerCardLabel,
    },
    heroProgressPct: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroProgressTrack: {
      height: 6,
      borderRadius: radii.pill,
      backgroundColor: colors.timerCardBorder,
      overflow: 'hidden',
    },
    heroProgressFill: {
      height: '100%',
      borderRadius: radii.pill,
      backgroundColor: colors.timerCardAccent,
    },
    heroProgressFillWarm: {
      backgroundColor: colors.videoTileAccentWarm,
    },
    noticeCard: {
      ...hairline.mutedCard(colors),
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.md,
      marginBottom: spacing.lg,
    },
    noticeDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.primaryText,
      marginTop: 5,
    },
    noticeCopy: {
      flex: 1,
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
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    sectionEyebrow: {
      fontSize: 11,
      lineHeight: 15,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.textSecondary,
    },
    sectionMeta: {
      ...typography.caption,
      color: colors.textMuted,
    },
    checklistCard: {
      ...hairline.card(colors),
      marginBottom: spacing.lg,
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
      borderRadius: radii.sm,
      backgroundColor: colors.background,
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
      fontWeight: '700',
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
      minHeight: 40,
      paddingHorizontal: spacing.lg,
      borderRadius: radii.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionPillText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    actions: {
      gap: spacing.sm,
    },
  });