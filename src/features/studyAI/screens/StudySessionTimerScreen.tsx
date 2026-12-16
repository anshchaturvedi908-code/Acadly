import { CommonActions } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { isUuid, redactErrorForUser } from '@shared/security';
import {
  Button,
  hairline,
  PressableScale,
  radii,
  Screen,
  SkeletonBox,
  spacing,
  StatusBanner,
  tabularNums,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import { FocusRingProgress } from '../components/FocusRingProgress';
import { StudyTutorModal } from '../components/StudyTutorModal';
import {
  useAbandonStudySession,
  useFinishStudySessionTimer,
  useFocusPreferences,
  useStudySession,
  useStudyTutorController,
} from '../hooks/useStudyAI';
import {
  FocusModeBridge,
  isNativeFocusBridgeAvailable,
} from '../native/FocusModeBridge';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'StudySessionTimer'>;

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0
    ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;
}

export function StudySessionTimerScreen({ route, navigation }: Props) {
  useKeepAwake();

  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const rawSessionId = route.params?.sessionId ?? '';
  const sessionId = isUuid(rawSessionId) ? rawSessionId.trim() : '';
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const {
    data: session,
    isLoading: isSessionLoading,
    isError: isSessionError,
    refetch: refetchSession,
  } = useStudySession(sessionId);
  const { data: focusPrefs } = useFocusPreferences(userId);
  const abandonSession = useAbandonStudySession(userId);
  const finishSessionTimer = useFinishStudySessionTimer(userId);
  const tutor = useStudyTutorController({
    userId,
    sessionId,
    sessionTitle: session?.title,
    sourceFileName: session?.source_file_name,
    isOffline,
  });

  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [focusActive, setFocusActive] = useState(false);
  const [focusWarning, setFocusWarning] = useState<string | null>(null);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const pendingBackActionRef = useRef<unknown>(null);
  const finishedTriggeredRef = useRef(false);

  const navigateBackToSetup = useCallback(() => {
    finishedTriggeredRef.current = true;
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('StudyAISetup');
    }
  }, [navigation]);

  const finishAndOpenQuiz = useCallback(() => {
    if (finishedTriggeredRef.current) {
      return;
    }
    finishedTriggeredRef.current = true;
    setConfirmEndOpen(false);
    void FocusModeBridge.stopFocusSession().catch(() => undefined);
    void finishSessionTimer
      .mutateAsync(sessionId)
      .catch(() => undefined)
      .finally(() => {
        navigation.dispatch(
          CommonActions.reset({
            index: 1,
            routes: [
              { name: 'StudyAISetup' },
              { name: 'StudyQuiz', params: { sessionId } },
            ],
          }),
        );
      });
  }, [finishSessionTimer, navigation, sessionId]);

  const confirmAbandonSession = useCallback(() => {
    if (finishedTriggeredRef.current) {
      return;
    }
    finishedTriggeredRef.current = true;
    setConfirmEndOpen(false);
    const pendingAction = pendingBackActionRef.current;
    pendingBackActionRef.current = null;

    void FocusModeBridge.stopFocusSession().catch(() => undefined);
    void abandonSession
      .mutateAsync(sessionId)
      .catch(() => undefined)
      .finally(() => {
        if (pendingAction) {
          navigation.dispatch(pendingAction as never);
        } else {
          navigateBackToSetup();
        }
      });
  }, [abandonSession, navigateBackToSetup, navigation, sessionId]);

  const armFocusShield = useCallback(async () => {
    if (!session?.ends_at || !focusPrefs || !focusPrefs.strict_mode_enabled) {
      return;
    }

    if (!isNativeFocusBridgeAvailable) {
      setFocusActive(false);
      setFocusWarning(null);
      return;
    }

    try {
      const started = await FocusModeBridge.startFocusSession(
        focusPrefs.whitelisted_apps,
        session.ends_at,
      );
      setFocusActive(started);
      setFocusWarning(null);
    } catch (err) {
      setFocusActive(false);
      setFocusWarning(redactErrorForUser(err));
    }
  }, [focusPrefs, session?.ends_at]);

  // Arm native OS Focus Mode app restriction when session starts & re-check when returning from settings.
  useEffect(() => {
    void armFocusShield();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void armFocusShield();
      }
    });

    return () => {
      sub.remove();
      void FocusModeBridge.stopFocusSession().catch(() => undefined);
    };
  }, [armFocusShield]);

  // Accurate wall-clock countdown synced to session.ends_at
  useEffect(() => {
    if (!session?.ends_at) {
      return;
    }

    const updateRemaining = () => {
      const remaining = Math.max(
        0,
        Math.ceil((new Date(session.ends_at!).getTime() - Date.now()) / 1000),
      );
      setSecondsRemaining(remaining);

      if (remaining === 0 && !finishedTriggeredRef.current) {
        finishAndOpenQuiz();
      }
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [finishAndOpenQuiz, session?.ends_at]);

  // Intercept Android hardware back / gesture exit while focus timer is active
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (finishedTriggeredRef.current || !sessionId || !session) {
        return;
      }
      event.preventDefault();
      pendingBackActionRef.current = event.data.action;
      setConfirmEndOpen(true);
    });
    return unsubscribe;
  }, [navigation, session, sessionId]);

  if (!sessionId) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <StatusBanner message="Invalid study session link." tone="error" />
        <Button label="Back to Study AI" onPress={navigateBackToSetup} />
      </Screen>
    );
  }

  if (isSessionLoading) {
    return (
      <Screen scrollable={false} style={styles.loadingScreen}>
        <View style={styles.loadingTop}>
          <SkeletonBox width={132} height={28} borderRadius={radii.pill} />
          <SkeletonBox width="72%" height={28} borderRadius={radii.sm} />
        </View>
        <SkeletonBox width={256} height={256} borderRadius={128} />
        <SkeletonBox width="100%" height={76} borderRadius={radii.lg} />
      </Screen>
    );
  }

  if (isSessionError || !session) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <StatusBanner
          message={
            isSessionError
              ? 'Unable to load study session.'
              : 'Study session not found.'
          }
          tone="error"
        />
        {isSessionError ? (
          <Button label="Retry" onPress={() => void refetchSession()} />
        ) : null}
        <Button
          label="Back to Study AI"
          variant="secondary"
          onPress={navigateBackToSetup}
        />
      </Screen>
    );
  }

  const totalSeconds = Math.max(60, (session.duration_minutes || 25) * 60);
  const elapsedSeconds =
    secondsRemaining !== null
      ? Math.max(0, totalSeconds - secondsRemaining)
      : 0;
  const progress =
    secondsRemaining !== null
      ? Math.min(1, Math.max(0, elapsedSeconds / totalSeconds))
      : 0;
  const progressPercent = Math.round(progress * 100);

  const isBlockingPaused = focusPrefs?.strict_mode_enabled === false;
  const shieldStatusShort = focusWarning
    ? 'Action'
    : focusActive
      ? 'Locked'
      : isBlockingPaused
        ? 'Off'
        : 'Armed';

  const shieldPillLabel = focusActive
    ? 'Focus Shield Active'
    : isBlockingPaused
      ? 'Timer Active · Strict Shield Off'
      : !isNativeFocusBridgeAvailable
        ? 'Focus Timer Active · Preview'
        : focusWarning
          ? 'Shield Permission Needed'
          : 'Focus Shield Armed';

  return (
    <Screen scrollable={false} style={styles.screen}>
      {/* Top Focus Header */}
      <View style={styles.header}>
        <View style={styles.headerTopBar}>
          <View style={styles.trackPill}>
            <View style={styles.liveDot} />
            <Text
              style={styles.trackPillText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {session.study_niche} ·{' '}
              <Text style={tabularNums}>{session.duration_minutes}m</Text>
            </Text>
          </View>

          <PressableScale
            accessibilityLabel="Open AI Study Tutor"
            accessibilityHint={
              session.source_file_name
                ? `Ask doubts from ${session.source_file_name}`
                : 'Ask doubts from your active focus session'
            }
            hitSlop={4}
            onPress={tutor.openTutor}
            scaleTo={0.96}
            style={styles.tutorChip}
          >
            <View style={styles.tutorDot} />
            <Text style={styles.tutorChipText}>AI Tutor</Text>
          </PressableScale>
        </View>

        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={2}
          ellipsizeMode="tail"
        >
          {session.title}
        </Text>
      </View>

      {/* Center Focus Dial + Telemetry Bento */}
      <View style={styles.canvasCenter}>
        <View style={styles.timerStageCard}>
          <FocusRingProgress
            progress={progress}
            size={244}
            strokeWidth={9}
            breathing={secondsRemaining !== 0}
            accentColor={colors.timerCardAccent}
            trackColor={colors.timerCardBorder}
            surfaceColor={colors.timerCard}
          >
            <View style={styles.focusBadge}>
              <View style={styles.focusBadgeDot} />
              <Text style={styles.ringEyebrow}>FOCUSING</Text>
            </View>

            <Text style={[styles.timerValue, tabularNums]}>
              {secondsRemaining !== null
                ? formatCountdown(secondsRemaining)
                : '--:--'}
            </Text>

            <Text style={[styles.ringSubtext, tabularNums]}>
              Goal {session.duration_minutes}m · {progressPercent}%
            </Text>
          </FocusRingProgress>

          {/* 3-Column YPT Telemetry Strip */}
          <View style={styles.telemetryGrid}>
            <View style={styles.telemetryCell}>
              <Text style={styles.telemetryLabel}>Elapsed</Text>
              <Text style={[styles.telemetryValue, tabularNums]}>
                {formatCountdown(elapsedSeconds)}
              </Text>
            </View>
            <View style={styles.telemetryDivider} />
            <View style={styles.telemetryCell}>
              <Text style={styles.telemetryLabel}>Progress</Text>
              <Text style={[styles.telemetryValueAccent, tabularNums]}>
                {progressPercent}%
              </Text>
            </View>
            <View style={styles.telemetryDivider} />
            <View style={styles.telemetryCell}>
              <Text style={styles.telemetryLabel}>Shield</Text>
              <Text
                style={[
                  styles.telemetryValue,
                  focusWarning && styles.telemetryValueWarn,
                ]}
              >
                {shieldStatusShort}
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.shieldPill,
            focusWarning ? styles.shieldPillAttention : styles.shieldPillCalm,
          ]}
        >
          <View
            style={[
              styles.shieldDot,
              focusWarning
                ? styles.shieldDotAttention
                : focusActive
                  ? styles.shieldDotActive
                  : styles.shieldDotQuiet,
            ]}
          />
          <Text
            style={[
              styles.shieldPillText,
              focusWarning && styles.shieldPillTextAttention,
            ]}
          >
            {shieldPillLabel}
          </Text>
        </View>

        {focusWarning ? (
          <Text
            style={styles.warningCaption}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {focusWarning}
          </Text>
        ) : null}
      </View>

      {/* Bottom Controls */}
      <View
        style={[
          styles.bottomBlock,
          { paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}
      >
        <View style={styles.whitelistStrip}>
          <Text style={styles.whitelistLabel}>Allowed</Text>
          <Text
            style={styles.whitelistApps}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {(
              focusPrefs?.whitelisted_apps ?? [
                'phone',
                'messages',
                'calculator',
                'emergency',
              ]
            ).join(' · ')}
          </Text>
        </View>

        <Button
          label="Finish & Take Quiz"
          onPress={() => {
            pendingBackActionRef.current = null;
            setConfirmEndOpen(true);
          }}
        />

        <View style={styles.secondaryRow}>
          <Button
            label="Permissions"
            variant="secondary"
            onPress={() => navigation.navigate('FocusPermissions')}
            style={styles.subduedButton}
          />
          <Button
            label="End Early"
            variant="ghost"
            onPress={() => {
              pendingBackActionRef.current = null;
              setConfirmEndOpen(true);
            }}
            style={styles.subduedButton}
          />
        </View>
      </View>

      {/* End Session Confirmation Sheet */}
      <Modal
        visible={confirmEndOpen}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => {
          pendingBackActionRef.current = null;
          setConfirmEndOpen(false);
        }}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable
            accessibilityLabel="Resume study session"
            onPress={() => {
              pendingBackActionRef.current = null;
              setConfirmEndOpen(false);
            }}
            style={styles.sheetDismiss}
          />
          <View
            style={[
              styles.confirmSheet,
              {
                paddingBottom: Math.max(insets.bottom, spacing.xl),
                paddingLeft: Math.max(insets.left, spacing.xl),
                paddingRight: Math.max(insets.right, spacing.xl),
              },
            ]}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle} accessibilityRole="header">
              End this study sprint?
            </Text>
            <Text style={styles.sheetSubtitle}>
              Finish early to take your 10-question AI comprehension check, or
              keep studying until the timer completes.
            </Text>

            <View style={styles.sheetActions}>
              <Button
                label="Keep Studying"
                onPress={() => {
                  pendingBackActionRef.current = null;
                  setConfirmEndOpen(false);
                }}
              />
              <Button
                label="Finish & Open Quiz"
                variant="secondary"
                loading={finishSessionTimer.isPending}
                onPress={finishAndOpenQuiz}
              />
              <Button
                label="Abandon Sprint"
                variant="danger"
                loading={abandonSession.isPending}
                onPress={confirmAbandonSession}
              />
            </View>
          </View>
        </View>
      </Modal>

      <StudyTutorModal
        visible={tutor.visible}
        contextTitle={tutor.contextTitle}
        sourceFileName={tutor.sourceFileName}
        messages={tutor.messages}
        loadingHistory={tutor.loadingHistory}
        prompt={tutor.prompt}
        onChangePrompt={tutor.setPrompt}
        onSend={() => void tutor.sendPrompt()}
        onNewTopic={tutor.startNewTopic}
        onClose={tutor.closeTutor}
        sending={tutor.sending}
        attachingDocument={tutor.attachingDocument}
        canAttachDocument={tutor.canAttachDocument}
        onAttachDocument={tutor.attachDocument}
        onClearDocument={tutor.clearAttachedDocument}
        isOffline={isOffline}
        error={tutor.error}
      />
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      justifyContent: 'space-between',
    },
    loadingScreen: {
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.xl,
    },
    loadingTop: {
      width: '100%',
      alignItems: 'center',
      gap: spacing.sm,
    },
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    header: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    headerTopBar: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    trackPill: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    liveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.primaryText,
    },
    trackPillText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tutorChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 40,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    tutorDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.primaryText,
    },
    tutorChipText: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primaryText,
    },
    title: {
      ...typography.title,
      fontSize: 21,
      lineHeight: 27,
      color: colors.text,
      textAlign: 'center',
      paddingHorizontal: spacing.sm,
    },
    canvasCenter: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    timerStageCard: {
      width: '100%',
      backgroundColor: colors.timerCard,
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
      borderRadius: 24,
      paddingTop: spacing.lg,
      paddingBottom: spacing.md,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      gap: spacing.md,
    },
    focusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: spacing.xs,
    },
    focusBadgeDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.timerCardAccent,
    },
    ringEyebrow: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '700',
      color: colors.timerCardAccent,
      letterSpacing: 1.4,
    },
    timerValue: {
      fontSize: 48,
      lineHeight: 54,
      fontWeight: '700',
      color: colors.timerCardText,
      letterSpacing: -1.2,
    },
    ringSubtext: {
      ...typography.caption,
      color: colors.timerCardLabel,
      marginTop: 2,
    },
    telemetryGrid: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: colors.timerCardBorder,
      paddingTop: spacing.md,
    },
    telemetryCell: {
      flex: 1,
      alignItems: 'center',
      gap: 2,
    },
    telemetryDivider: {
      width: 1,
      height: 26,
      backgroundColor: colors.timerCardBorder,
    },
    telemetryLabel: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '500',
      color: colors.timerCardLabel,
    },
    telemetryValue: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    telemetryValueAccent: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    telemetryValueWarn: {
      color: colors.accentText,
    },
    shieldPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      borderRadius: radii.pill,
      borderWidth: 1,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    shieldPillCalm: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    shieldPillAttention: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    shieldDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    shieldDotActive: {
      backgroundColor: colors.primaryText,
    },
    shieldDotQuiet: {
      backgroundColor: colors.textMuted,
    },
    shieldDotAttention: {
      backgroundColor: colors.accentText,
    },
    shieldPillText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.text,
    },
    shieldPillTextAttention: {
      color: colors.accentText,
    },
    warningCaption: {
      ...typography.caption,
      color: colors.textSecondary,
      textAlign: 'center',
      paddingHorizontal: spacing.lg,
    },
    bottomBlock: {
      gap: spacing.sm,
    },
    whitelistStrip: {
      ...hairline.card(colors),
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.md,
    },
    whitelistLabel: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    whitelistApps: {
      flex: 1,
      textAlign: 'right',
      ...typography.caption,
      color: colors.text,
      textTransform: 'capitalize',
      fontWeight: '600',
    },
    secondaryRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    subduedButton: {
      flex: 1,
    },
    sheetBackdrop: {
      flex: 1,
      backgroundColor: colors.modalScrim,
      justifyContent: 'flex-end',
    },
    sheetDismiss: {
      flex: 1,
    },
    confirmSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderTopWidth: 1,
      borderColor: colors.border,
      paddingTop: spacing.sm,
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      marginBottom: spacing.lg,
    },
    sheetTitle: {
      ...typography.heading,
      fontSize: 20,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    sheetSubtitle: {
      ...typography.body,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    sheetActions: {
      gap: spacing.sm,
    },
  });