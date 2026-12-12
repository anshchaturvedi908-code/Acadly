import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth, useMyProfile } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { sanitizePlainText } from '@shared/security';
import {
  Button,
  colors,
  Input,
  radii,
  Screen,
  spacing,
  StatusBanner,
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
  return (
    <Pressable onPress={() => onPress(session)} style={styles.historyRow}>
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
      <Text style={styles.scoreBadge}>
        {session.quiz_score !== null
          ? `${session.quiz_score}/10`
          : session.status === 'active'
            ? 'Resume'
            : 'Quiz'}
      </Text>
    </Pressable>
  );
});

export function StudyAIScreen({ navigation }: Props) {
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const { data: profile } = useMyProfile(userId);
  const { data: focusPrefs } = useFocusPreferences(userId);
  const { data: sessions = [], isLoading: isHistoryLoading } =
    useStudySessions(userId);
  const startSession = useStartStudySession(userId);

  const [durationMinutes, setDurationMinutes] = useState<number>(25);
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
    setCustomMinutesText(raw);
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      setDurationMinutes(parsed);
    }
  };

  const handlePickDocument = async () => {
    setError(null);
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
  };

  const handleStartSession = async () => {
    setError(null);

    if (
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 5 ||
      durationMinutes > 180
    ) {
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
      setError(
        err instanceof Error ? err.message : 'Unable to start study session',
      );
    }
  };

  const handleOpenSession = useCallback(
    (session: StudySessionSummary) => {
      if (session.status === 'active') {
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
      <Text style={styles.title}>Study with AI</Text>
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
              style={styles.notesInput}
              multiline
              textAlignVertical="top"
              value={pastedNotes}
              onChangeText={setPastedNotes}
              placeholder="Paste lecture notes, key concepts, or textbook excerpts…"
              placeholderTextColor={colors.textMuted}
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
            : `Start ${durationMinutes}-Min Focus Session`
        }
        loading={startSession.isPending}
        disabled={isOffline}
        onPress={() => void handleStartSession()}
        style={styles.startButton}
      />

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recent Study History</Text>
        {isHistoryLoading ? (
          <Text style={styles.muted}>Loading sessions…</Text>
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

const styles = StyleSheet.create({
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
    color: colors.primary,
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
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.primary,
  },
  tabRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  tabButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  tabButtonActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  tabButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tabButtonTextActive: {
    color: colors.primary,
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
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
  },
});
