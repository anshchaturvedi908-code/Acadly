import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth, useMyProfile } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { redactErrorForUser, sanitizePlainText } from '@shared/security';
import {
  Button,
  Input,
  radii,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import {
  useFocusPreferences,
  useStartStudySession,
  useStudySessions,
} from '../hooks/useStudyAI';
import type {
  PickedStudyFile,
  StudyMaterialSourceType,
  StudySessionSummary,
} from '../types';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'StudyAISetup'>;

const DURATION_PRESETS = [25, 45, 60, 90, 120, 180] as const;

const SessionHistoryRow = React.memo(function SessionHistoryRow({
  session,
  onPress,
}: {
  session: StudySessionSummary;
  onPress: (session: StudySessionSummary) => void;
}) {
  const styles = useThemeStyles(createStyles);
  const isExpiredActive =
    session.status === 'active' &&
    Boolean(session.ends_at) &&
    new Date(session.ends_at!).getTime() <= Date.now();

  const badgeText =
    session.quiz_score !== null
      ? `${session.quiz_score}/10`
      : session.status === 'abandoned'
        ? 'Ended'
        : session.status === 'active' && !isExpiredActive
          ? 'Resume'
          : 'Quiz';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open study session ${session.title}`}
      onPress={() => onPress(session)}
      style={styles.historyRow}
    >
      <View style={styles.historyMeta}>
        <Text style={styles.historyTitle} numberOfLines={1}>
          {session.title}
        </Text>
        <Text style={styles.historySubtitle}>
          {session.duration_minutes}m • {session.status}
          {session.weak_areas.length > 0
            ? ` • Weak: ${session.weak_areas.slice(0, 2).join(', ')}`
            : ''}
        </Text>
      </View>
      <Text style={styles.scoreBadge}>{badgeText}</Text>
    </Pressable>
  );
});

export function StudyAIScreen({ navigation }: Props) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const { data: profile } = useMyProfile(userId);
  const {
    data: focusPrefs,
    isError: isPrefsError,
    refetch: refetchPrefs,
  } = useFocusPreferences(userId);
  const {
    data: sessions = [],
    isLoading: isHistoryLoading,
    isError: isHistoryError,
    refetch: refetchHistory,
  } = useStudySessions(userId);
  const startSession = useStartStudySession(userId);

  const [durationMinutes, setDurationMinutes] = useState<number | null>(25);
  const [customMinutesText, setCustomMinutesText] = useState('25');
  const [sourceType, setSourceType] = useState<StudyMaterialSourceType>('topic');
  const [subjectTopic, setSubjectTopic] = useState('');
  const [pastedNotes, setPastedNotes] = useState('');
  const [pickedFile, setPickedFile] = useState<PickedStudyFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSelectPreset = (minutes: number) => {
    setDurationMinutes(minutes);
    setCustomMinutesText(String(minutes));
  };

  const handleCustomMinutesChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^0-9]/g, '');
    setCustomMinutesText(digitsOnly);
    if (!digitsOnly) {
      setDurationMinutes(null);
      return;
    }
    const parsed = Number.parseInt(digitsOnly, 10);
    setDurationMinutes(Number.isFinite(parsed) ? parsed : null);
  };

  const isDurationValid =
    durationMinutes !== null &&
    Number.isInteger(durationMinutes) &&
    durationMinutes >= 5 &&
    durationMinutes <= 180;

  const handlePickDocument = async () => {
    setError(null);
    try {
      const DocumentPicker = await import('expo-document-picker');
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'text/plain', 'text/markdown'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      if (asset.size && asset.size > 10 * 1024 * 1024) {
        setError('Study file must be 10 MB or smaller.');
        return;
      }

      setPickedFile({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType ?? 'application/pdf',
        size: asset.size,
      });
    } catch (err) {
      setError(redactErrorForUser(err));
    }
  };

  const handleStartSession = async () => {
    if (startSession.isPending || isOffline) {
      return;
    }
    setError(null);

    if (!isDurationValid || durationMinutes === null) {
      setError('Select a duration between 5 and 180 minutes (up to 3 hours).');
      return;
    }

    const cleanTopic = sanitizePlainText(subjectTopic, 160);
    const cleanNotes = sanitizePlainText(pastedNotes, 30000);

    if (sourceType === 'topic' && cleanTopic.length < 2) {
      setError('Enter a subject or topic name before starting.');
      return;
    }
    if (sourceType === 'notes' && cleanNotes.length < 15) {
      setError('Paste at least a short paragraph of study notes.');
      return;
    }
    if (sourceType === 'file' && !pickedFile) {
      setError('Select a PDF or text file to upload.');
      return;
    }

    try {
      const session = await startSession.mutateAsync({
        durationMinutes,
        sourceType,
        subjectTopic: cleanTopic || undefined,
        pastedNotes: sourceType === 'notes' ? cleanNotes : undefined,
        file: sourceType === 'file' ? pickedFile : null,
      });

      navigation.navigate('StudySessionTimer', { sessionId: session.id });
    } catch (err) {
      setError(redactErrorForUser(err));
    }
  };

  const handleOpenSession = useCallback(
    (session: StudySessionSummary) => {
      const isStillRunning =
        session.status === 'active' &&
        Boolean(session.ends_at) &&
        new Date(session.ends_at!).getTime() > Date.now();

      if (isStillRunning) {
        navigation.navigate('StudySessionTimer', {
          sessionId: session.id,
        });
      } else {
        navigation.navigate('StudyQuiz', { sessionId: session.id });
      }
    },
    [navigation],
  );

  return (
    <Screen>
      <Text style={styles.title} accessibilityRole="header">
        Study with AI
      </Text>
      <Text style={styles.subtitle}>
        Tailored for{' '}
        <Text style={styles.highlight}>{profile?.study_niche ?? 'your'}</Text>{' '}
        focus sprints with OS distraction blocking &amp; post-session 10-question
        AI quizzes.
      </Text>

      {error ? <StatusBanner message={error} tone="error" /> : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>1. Study Duration (25m – 3h)</Text>
        <View style={styles.chipRow}>
          {DURATION_PRESETS.map((mins) => {
            const active = durationMinutes === mins;
            return (
              <Pressable
                key={mins}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => handleSelectPreset(mins)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Input
          label="Custom Minutes (5 – 180)"
          value={customMinutesText}
          onChangeText={handleCustomMinutesChange}
          keyboardType="number-pad"
          placeholder="25"
          error={
            customMinutesText.length > 0 && !isDurationValid
              ? 'Enter a number from 5 to 180 minutes'
              : null
          }
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>2. Required Study Material</Text>
        <View style={styles.tabRow}>
          {(
            [
              { id: 'topic', label: 'Topic' },
              { id: 'notes', label: 'Paste Notes' },
              { id: 'file', label: 'PDF / Text' },
            ] as const
          ).map((tab) => {
            const active = sourceType === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setSourceType(tab.id)}
                style={[styles.tabButton, active && styles.tabButtonActive]}
              >
                <Text
                  style={[
                    styles.tabButtonText,
                    active && styles.tabButtonTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Input
          label={
            sourceType === 'topic'
              ? 'Subject / Topic Name *'
              : 'Subject / Topic Label (optional)'
          }
          value={subjectTopic}
          onChangeText={setSubjectTopic}
          placeholder="e.g., Operating Systems — Deadlocks & Scheduling"
        />

        {sourceType === 'notes' ? (
          <View style={styles.notesContainer}>
            <Text style={styles.notesLabel}>Pasted Study Notes *</Text>
            <TextInput
              accessibilityLabel="Pasted Study Notes"
              style={styles.notesInput}
              multiline
              textAlignVertical="top"
              value={pastedNotes}
              onChangeText={setPastedNotes}
              placeholder="Paste lecture notes, key concepts, or textbook excerpts…"
              placeholderTextColor={colors.textMuted}
              keyboardAppearance={isDark ? 'dark' : 'light'}
              maxLength={30000}
            />
          </View>
        ) : null}

        {sourceType === 'file' ? (
          <View style={styles.fileBox}>
            <Text style={styles.fileHint}>
              {pickedFile
                ? `Selected: ${pickedFile.name}`
                : 'Upload a PDF or .txt/.md file (extracted securely & temporarily).'}
            </Text>
            <Button
              label={pickedFile ? 'Change File' : 'Pick PDF or Text File'}
              variant="secondary"
              onPress={() => void handlePickDocument()}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>3. Focus Mode (App Restriction)</Text>
        {isPrefsError ? (
          <View style={styles.errorRow}>
            <Text style={styles.errorText}>
              Unable to load Focus Mode whitelist.
            </Text>
            <Button
              label="Retry Preferences"
              variant="secondary"
              onPress={() => void refetchPrefs()}
            />
          </View>
        ) : (
          <Text style={styles.cardNote}>
            {focusPrefs?.strict_mode_enabled ?? true
              ? `Enabled • Allowed: ${(
                  focusPrefs?.whitelisted_apps ?? [
                    'phone',
                    'messages',
                    'calculator',
                    'emergency',
                  ]
                ).join(', ')}`
              : 'Strict blocking paused in settings'}
          </Text>
        )}
        <View style={styles.focusActions}>
          <Button
            label="Whitelist Apps"
            variant="secondary"
            onPress={() => navigation.navigate('FocusWhitelist')}
            style={styles.halfButton}
          />
          <Button
            label="OS Permissions"
            variant="secondary"
            onPress={() => navigation.navigate('FocusPermissions')}
            style={styles.halfButton}
          />
        </View>
      </View>

      <Button
        label={
          isOffline
            ? 'Offline — Reconnect to Start Session'
            : isDurationValid
              ? `Start ${durationMinutes}-Min Focus Session`
              : 'Enter Valid Duration (5–180 Min)'
        }
        loading={startSession.isPending}
        disabled={isOffline || !isDurationValid}
        onPress={() => void handleStartSession()}
        style={styles.startButton}
      />

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recent Study History</Text>
        {isHistoryLoading ? (
          <Text style={styles.muted}>Loading sessions…</Text>
        ) : isHistoryError ? (
          <View style={styles.errorRow}>
            <Text style={styles.errorText}>Unable to load study history.</Text>
            <Button
              label="Retry History"
              variant="secondary"
              onPress={() => void refetchHistory()}
            />
          </View>
        ) : sessions.length === 0 ? (
          <Text style={styles.muted}>
            No completed AI study sessions yet.
          </Text>
        ) : (
          sessions.map((session) => (
            <SessionHistoryRow
              key={session.id}
              session={session}
              onPress={handleOpenSession}
            />
          ))
        )}
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    title: {
      fontSize: 26,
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
    highlight: {
      fontWeight: '700',
      color: colors.primaryText,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.md,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    chip: {
      minHeight: 40,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    chipActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
    },
    chipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.primaryText,
    },
    tabRow: {
      flexDirection: 'row',
      gap: spacing.xs,
      marginBottom: spacing.md,
    },
    tabButton: {
      flex: 1,
      minHeight: 44,
      justifyContent: 'center',
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    tabButtonActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
    },
    tabButtonText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tabButtonTextActive: {
      color: colors.primaryText,
    },
    notesContainer: {
      marginTop: spacing.xs,
    },
    notesLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    notesInput: {
      minHeight: 130,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      padding: spacing.md,
      fontSize: 14,
      color: colors.text,
    },
    fileBox: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radii.md,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    fileHint: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    cardNote: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: spacing.md,
    },
    focusActions: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    halfButton: {
      flex: 1,
    },
    startButton: {
      marginBottom: spacing.lg,
    },
    muted: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    errorRow: {
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    errorText: {
      fontSize: 13,
      color: colors.dangerText,
    },
    historyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.sm,
    },
    historyMeta: {
      flex: 1,
    },
    historyTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    historySubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    scoreBadge: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.full,
    },
  });
