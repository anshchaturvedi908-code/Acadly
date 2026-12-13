import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '@features/auth';
import { isUuid, redactErrorForUser } from '@shared/security';
import {
  Button,
  radii,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import {
  useAbandonStudySession,
  useFocusPreferences,
  useStudySession,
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
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function StudySessionTimerScreen({ route, navigation }: Props) {
  useKeepAwake();

  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const rawSessionId = route.params?.sessionId ?? '';
  const sessionId = isUuid(rawSessionId) ? rawSessionId.trim() : '';
  const { userId } = useAuth();
  const {
    data: session,
    isLoading: isSessionLoading,
    isError: isSessionError,
    refetch: refetchSession,
  } = useStudySession(sessionId);
  const { data: focusPrefs } = useFocusPreferences(userId);
  const abandonSession = useAbandonStudySession(userId);

  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [focusActive, setFocusActive] = useState(false);
  const [focusWarning, setFocusWarning] = useState<string | null>(null);
  const finishedTriggeredRef = useRef(false);

  const navigateBackToSetup = useCallback(() => {
    finishedTriggeredRef.current = true;
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('StudyAISetup');
    }
  }, [navigation]);

  const armFocusShield = useCallback(async () => {
    if (!session?.ends_at || !focusPrefs || !focusPrefs.strict_mode_enabled) {
      return;
    }

    if (!isNativeFocusBridgeAvailable) {
      setFocusWarning(
        'Running without native Focus Mode build — app blocking is simulated in JS.',
      );
      setFocusActive(false);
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

  // Arm native OS Focus Mode app restriction when session starts & re-check when
  // returning from OS permission settings.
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
        finishedTriggeredRef.current = true;
        void FocusModeBridge.stopFocusSession().catch(() => undefined);
        navigation.replace('StudyQuiz', { sessionId });
      }
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [navigation, session?.ends_at, sessionId]);

  // Intercept Android hardware back / gesture exit while focus timer is active
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (finishedTriggeredRef.current || !sessionId || !session) {
        return;
      }

      event.preventDefault();
      Alert.alert(
        'End Focus Session?',
        'Choose whether to take your AI quiz now or abandon this focus sprint.',
        [
          { text: 'Keep Studying', style: 'cancel' },
          {
            text: 'Finish & Take Quiz',
            onPress: () => {
              finishedTriggeredRef.current = true;
              void FocusModeBridge.stopFocusSession().catch(() => undefined);
              navigation.replace('StudyQuiz', { sessionId });
            },
          },
          {
            text: 'Abandon Session',
            style: 'destructive',
            onPress: () => {
              finishedTriggeredRef.current = true;
              void FocusModeBridge.stopFocusSession().catch(() => undefined);
              void abandonSession
                .mutateAsync(sessionId)
                .catch(() => undefined)
                .finally(() => navigation.dispatch(event.data.action));
            },
          },
        ],
      );
    });
    return unsubscribe;
  }, [abandonSession, navigation, session, sessionId]);

  const handleFinishEarly = () => {
    Alert.alert(
      'Finish Study Session?',
      'Ready to end your timer and generate your 10-question AI comprehension quiz?',
      [
        { text: 'Keep Studying', style: 'cancel' },
        {
          text: 'Take Quiz Now',
          onPress: () => {
            finishedTriggeredRef.current = true;
            void FocusModeBridge.stopFocusSession().catch(() => undefined);
            navigation.replace('StudyQuiz', { sessionId });
          },
        },
      ],
    );
  };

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
      <Screen scrollable={false} style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.loadingText}>Loading focus session…</Text>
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

  return (
    <Screen scrollable={false} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.nicheBadge}>
          {session.study_niche} • {session.duration_minutes}m
        </Text>
        <Text style={styles.title} accessibilityRole="header">
          {session.title}
        </Text>
      </View>

      {focusWarning ? (
        <StatusBanner message={focusWarning} tone="error" />
      ) : null}

      <View style={styles.timerCard}>
        <Text style={styles.timerLabel}>Remaining Study Time</Text>
        <Text style={styles.timerValue}>
          {secondsRemaining !== null
            ? formatCountdown(secondsRemaining)
            : '--:--'}
        </Text>
        <Text style={styles.focusStatus}>
          {focusActive
            ? 'Focus Mode Shield ACTIVE — distracting apps blocked'
            : 'Focus timer running'}
        </Text>
      </View>

      <View style={styles.whitelistCard}>
        <Text style={styles.whitelistTitle}>Whitelisted Essentials</Text>
        <Text style={styles.whitelistText}>
          {(
            focusPrefs?.whitelisted_apps ?? [
              'phone',
              'messages',
              'calculator',
              'emergency',
            ]
          ).join(' • ')}
        </Text>
      </View>

      <View style={styles.actions}>
        <Button
          label="Finish & Generate AI Quiz"
          onPress={handleFinishEarly}
          style={styles.actionButton}
        />
        <Button
          label="Configure Permissions"
          variant="secondary"
          onPress={() => navigation.navigate('FocusPermissions')}
        />
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      justifyContent: 'space-between',
    },
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    loadingText: {
      fontSize: 15,
      color: colors.textSecondary,
    },
    header: {
      marginTop: spacing.md,
    },
    nicheBadge: {
      alignSelf: 'flex-start',
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.full,
      marginBottom: spacing.sm,
    },
    title: {
      fontSize: 24,
      fontWeight: '700',
      color: colors.text,
    },
    timerCard: {
      backgroundColor: colors.timerCard,
      borderRadius: radii.lg,
      padding: spacing.xxl,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
    },
    timerLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.timerCardLabel,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
    },
    timerValue: {
      fontSize: 52,
      fontWeight: '800',
      color: colors.timerCardText,
      marginVertical: spacing.md,
      fontVariant: ['tabular-nums'],
    },
    focusStatus: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.timerCardAccent,
      textAlign: 'center',
    },
    whitelistCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    whitelistTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    whitelistText: {
      fontSize: 13,
      color: colors.textSecondary,
      textTransform: 'capitalize',
    },
    actions: {
      gap: spacing.sm,
    },
    actionButton: {
      marginBottom: spacing.xs,
    },
  });
