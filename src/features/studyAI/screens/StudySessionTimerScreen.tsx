import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@features/auth';
import { Button, colors, radii, Screen, spacing, StatusBanner } from '@shared/ui';

import { useFocusPreferences, useStudySession } from '../hooks/useStudyAI';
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
  const { sessionId } = route.params;
  const { userId } = useAuth();
  const { data: session } = useStudySession(sessionId);
  const { data: focusPrefs } = useFocusPreferences(userId);

  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [focusActive, setFocusActive] = useState(false);
  const [focusWarning, setFocusWarning] = useState<string | null>(null);
  const finishedTriggeredRef = useRef(false);

  // Start native OS Focus Mode app restriction when session is active
  useEffect(() => {
    if (!session?.ends_at || !focusPrefs) {
      return;
    }
    if (!focusPrefs.strict_mode_enabled) {
      return;
    }

    let active = true;
    void (async () => {
      try {
        if (!isNativeFocusBridgeAvailable) {
          setFocusWarning(
            'Running without native Focus Mode build — app blocking is simulated in JS.',
          );
          return;
        }
        const started = await FocusModeBridge.startFocusSession(
          focusPrefs.whitelisted_apps,
          session.ends_at!,
        );
        if (active) {
          setFocusActive(started);
        }
      } catch (err) {
        if (active) {
          setFocusWarning(
            err instanceof Error
              ? err.message
              : 'Grant Focus Mode permissions to block distracting apps.',
          );
        }
      }
    })();

    return () => {
      active = false;
      void FocusModeBridge.stopFocusSession().catch(() => {});
    };
  }, [focusPrefs, session?.ends_at]);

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
        void FocusModeBridge.stopFocusSession().catch(() => {});
        navigation.replace('StudyQuiz', { sessionId });
      }
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [navigation, session?.ends_at, sessionId]);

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
            void FocusModeBridge.stopFocusSession().catch(() => {});
            navigation.replace('StudyQuiz', { sessionId });
          },
        },
      ],
    );
  };

  return (
    <Screen scrollable={false} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.nicheBadge}>
          {session?.study_niche ?? 'Focus'} • {session?.duration_minutes ?? 25}m
        </Text>
        <Text style={styles.title}>{session?.title ?? 'Study Session'}</Text>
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
          {(focusPrefs?.whitelisted_apps ?? ['phone', 'messages', 'calculator', 'emergency']).join(
            ' • ',
          )}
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

const styles = StyleSheet.create({
  screen: {
    justifyContent: 'space-between',
  },
  header: {
    marginTop: spacing.md,
  },
  nicheBadge: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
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
    backgroundColor: '#0F172A',
    borderRadius: radii.lg,
    padding: spacing.xxl,
    alignItems: 'center',
  },
  timerLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  timerValue: {
    fontSize: 52,
    fontWeight: '800',
    color: '#FFFFFF',
    marginVertical: spacing.md,
    fontVariant: ['tabular-nums'],
  },
  focusStatus: {
    fontSize: 13,
    fontWeight: '600',
    color: '#86EFAC',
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
