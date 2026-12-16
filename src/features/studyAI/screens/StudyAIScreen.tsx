import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth, useMyProfile } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { redactErrorForUser, sanitizePlainText } from '@shared/security';
import {
  Button,
  hairline,
  Input,
  OfflineBanner,
  PressableScale,
  radii,
  spacing,
  StatusBanner,
  tabularNums,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import { StudyTutorModal } from '../components/StudyTutorModal';
import { VoiceTutorCard } from '../components/VoiceTutorCard';
import {
  useFocusPreferences,
  useStartStudySession,
  useStudySessions,
  useStudyTutorController,
} from '../hooks/useStudyAI';
import { pickStudyDocumentFile } from '../utils/pickStudyDocument';
import type {
  PickedStudyFile,
  StudyMaterialSourceType,
  StudySessionSummary,
} from '../types';
import type { StudyAIStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<StudyAIStackParamList, 'StudyAISetup'>;

const DURATION_PRESETS = [15, 25, 45, 60, 90] as const;

function formatFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || bytes <= 0) {
    return 'Ready';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function resolveFileBadge(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) {
    return 'PDF';
  }
  if (lower.endsWith('.md')) {
    return 'MD';
  }
  if (lower.endsWith('.txt')) {
    return 'TXT';
  }
  return 'DOC';
}

const SESSION_STATUS_LABELS: Record<StudySessionSummary['status'], string> = {
  setup: 'Tutor doc',
  active: 'In progress',
  quiz_ready: 'Quiz ready',
  completed: 'Completed',
  abandoned: 'Ended early',
};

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

  const statusLabel = isExpiredActive
    ? 'Quiz ready'
    : SESSION_STATUS_LABELS[session.status];

  const badgeText =
    session.quiz_score !== null
      ? `${session.quiz_score}/10`
      : session.status === 'abandoned'
        ? 'Ended'
        : session.status === 'active' && !isExpiredActive
          ? 'Resume'
          : session.status === 'setup'
            ? 'Tutor'
            : 'Quiz';

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Open study session ${session.title}`}
      onPress={() => onPress(session)}
      scaleTo={0.98}
      style={styles.historyRow}
    >
      <View style={styles.historyMeta}>
        <Text
          style={styles.historyTitle}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {session.title}
        </Text>
        <Text
          style={styles.historySubtitle}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          <Text style={tabularNums}>{session.duration_minutes}m</Text>
          {` · ${statusLabel}`}
          {session.weak_areas.length > 0
            ? ` · Focus: ${session.weak_areas.slice(0, 2).join(', ')}`
            : ''}
        </Text>
      </View>
      <View style={styles.scorePill}>
        <Text style={[styles.scoreBadgeText, tabularNums]}>{badgeText}</Text>
      </View>
    </PressableScale>
  );
});

export function StudyAIScreen({ navigation }: Props) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const { data: profile } = useMyProfile(userId);
  const [historyLimit, setHistoryLimit] = useState(20);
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
  } = useStudySessions(userId, historyLimit);
  const startSession = useStartStudySession(userId);

  const [durationMinutes, setDurationMinutes] = useState<number | null>(25);
  const [customMinutesText, setCustomMinutesText] = useState('25');
  const [sourceType, setSourceType] = useState<StudyMaterialSourceType>('topic');
  const [subjectTopic, setSubjectTopic] = useState('');
  const [pastedNotes, setPastedNotes] = useState('');
  const [pickedFile, setPickedFile] = useState<PickedStudyFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeRunningSession = useMemo(
    () =>
      sessions.find(
        (session) =>
          session.status === 'active' &&
          Boolean(session.ends_at) &&
          new Date(session.ends_at!).getTime() > Date.now(),
      ),
    [sessions],
  );

  const tutor = useStudyTutorController({
    userId,
    sessionId: activeRunningSession?.id,
    sessionTitle: activeRunningSession?.title,
    sourceFileName: activeRunningSession?.source_file_name,
    isOffline,
  });
  const { openSessionTutor } = tutor;

  const applyMinutes = (minutes: number) => {
    const clamped = Math.max(5, Math.min(180, minutes));
    setDurationMinutes(clamped);
    setCustomMinutesText(String(clamped));
  };

  const handleStepMinutes = (delta: number) => {
    const base =
      durationMinutes !== null && Number.isInteger(durationMinutes)
        ? durationMinutes
        : 25;
    applyMinutes(base + delta);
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

  const cleanTopic = sanitizePlainText(subjectTopic, 160);
  const cleanNotes = sanitizePlainText(pastedNotes, 30000);
  const hasRequiredMaterial =
    (sourceType === 'topic' && cleanTopic.length >= 2) ||
    (sourceType === 'notes' && cleanNotes.length >= 15) ||
    (sourceType === 'file' && Boolean(pickedFile));

  const handlePickDocument = async () => {
    setError(null);
    try {
      const picked = await pickStudyDocumentFile();
      if (picked) {
        setPickedFile(picked);
      }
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
      setError('Select a duration between 5 and 180 minutes.');
      return;
    }

    if (sourceType === 'topic' && cleanTopic.length < 2) {
      setError('Enter a subject or topic name before starting.');
      return;
    }
    if (sourceType === 'notes' && cleanNotes.length < 15) {
      setError('Paste at least a short paragraph of study notes.');
      return;
    }
    if (sourceType === 'file' && !pickedFile) {
      setError('Select a PDF, TXT, or MD file to upload.');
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

      setSubjectTopic('');
      setPastedNotes('');
      setPickedFile(null);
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
      } else if (session.status === 'setup' && !session.ends_at) {
        openSessionTutor(session);
      } else {
        navigation.navigate('StudyQuiz', { sessionId: session.id });
      }
    },
    [navigation, openSessionTutor],
  );

  const ctaLabel = isOffline
    ? 'Offline · Reconnect to Start'
    : !isDurationValid
      ? 'Enter Duration (5–180 min)'
      : !hasRequiredMaterial
        ? 'Add Study Material Above'
        : `Start Focus Session (${durationMinutes}m)`;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <OfflineBanner />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerCopy}>
              <Text style={styles.title} accessibilityRole="header">
                Study with AI
              </Text>
              <Text style={styles.subtitle}>
                {profile?.study_niche
                  ? `${profile.study_niche} focus sprint · 10-question check`
                  : 'Deep focus sprint · 10-question comprehension check'}
              </Text>
            </View>

            <PressableScale
              accessibilityLabel="Open AI Study Tutor"
              hitSlop={4}
              onPress={tutor.openTutor}
              scaleTo={0.96}
              style={styles.tutorChip}
            >
              <View style={styles.tutorDot} />
              <Text style={styles.tutorChipText}>AI Tutor</Text>
            </PressableScale>
          </View>

          {error ? <StatusBanner message={error} tone="error" /> : null}

          <VoiceTutorCard
            userId={userId}
            aiTutorName={profile?.ai_tutor_name ?? 'Anti-Gravity'}
            isOffline={isOffline}
            tutorBusy={tutor.sending || tutor.attachingDocument}
            askQuestion={tutor.sendVoicePrompt}
          />

          {/* Step 1: Study Material */}
          <View style={styles.stepHeader}>
            <View style={styles.stepPill}>
              <Text style={[styles.stepPillText, tabularNums]}>01</Text>
            </View>
            <Text style={styles.stepTitle}>Study Material</Text>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.segmentTrack} accessibilityRole="tablist">
              {(
                [
                  { id: 'topic', label: 'Topic' },
                  { id: 'notes', label: 'Paste Notes' },
                  { id: 'file', label: 'Upload File' },
                ] as const
              ).map((tab) => {
                const active = sourceType === tab.id;
                return (
                  <PressableScale
                    key={tab.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSourceType(tab.id)}
                    scaleTo={0.98}
                    style={[
                      styles.segmentTab,
                      active && styles.segmentTabActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentTabText,
                        active && styles.segmentTabTextActive,
                      ]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      {tab.label}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <Input
              label={
                sourceType === 'topic'
                  ? 'Subject or Topic *'
                  : 'Subject Label (optional)'
              }
              value={subjectTopic}
              onChangeText={setSubjectTopic}
              returnKeyType={sourceType === 'topic' ? 'done' : 'next'}
              placeholder="e.g., Operating Systems — Deadlocks"
              containerStyle={
                sourceType === 'topic' ? styles.noBottomMargin : undefined
              }
            />

            {sourceType === 'notes' ? (
              <View style={styles.notesWrap}>
                <View style={styles.notesHeader}>
                  <Text style={styles.notesLabel}>Lecture Notes *</Text>
                  <Text style={[styles.notesCounter, tabularNums]}>
                    {cleanNotes.length} / 30,000
                  </Text>
                </View>
                <TextInput
                  accessibilityLabel="Lecture Notes"
                  style={styles.notesInput}
                  multiline
                  textAlignVertical="top"
                  value={pastedNotes}
                  onChangeText={setPastedNotes}
                  placeholder="Paste outlines, key concepts, or textbook excerpts..."
                  placeholderTextColor={colors.textMuted}
                  keyboardAppearance={isDark ? 'dark' : 'light'}
                  maxLength={30000}
                />
              </View>
            ) : null}

            {sourceType === 'file' ? (
              pickedFile ? (
                <View style={styles.fileSelectedZone}>
                  <View style={styles.fileHeader}>
                    <View style={styles.fileTypeBadge}>
                      <Text style={styles.fileTypeText}>
                        {resolveFileBadge(pickedFile.name)}
                      </Text>
                    </View>
                    <View style={styles.fileMeta}>
                      <Text
                        style={styles.fileName}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {pickedFile.name}
                      </Text>
                      <Text style={[styles.fileSize, tabularNums]}>
                        {formatFileSize(pickedFile.size)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.fileActionsRow}>
                    <PressableScale
                      accessibilityLabel="Change study file"
                      onPress={() => void handlePickDocument()}
                      style={styles.fileActionBtn}
                    >
                      <Text style={styles.fileChangeText}>Replace File</Text>
                    </PressableScale>
                    <PressableScale
                      accessibilityLabel="Remove study file"
                      onPress={() => setPickedFile(null)}
                      style={[styles.fileActionBtn, styles.fileRemoveBtn]}
                    >
                      <Text style={styles.fileRemoveText}>Remove</Text>
                    </PressableScale>
                  </View>
                </View>
              ) : (
                <PressableScale
                  accessibilityLabel="Pick a PDF, TXT, or MD file"
                  onPress={() => void handlePickDocument()}
                  style={styles.dropZone}
                >
                  <View style={styles.dropIconFrame} accessibilityElementsHidden>
                    <View style={styles.dropIconPage} />
                    <View style={styles.dropIconLine} />
                  </View>
                  <Text style={styles.dropTitle}>
                    Select PDF, TXT, or MD file
                  </Text>
                  <Text style={styles.dropSubtitle}>
                    Up to 10 MB · Processed temporarily for quiz synthesis
                  </Text>
                </PressableScale>
              )
            ) : null}
          </View>

          {/* Step 2: Duration */}
          <View style={styles.stepHeader}>
            <View style={styles.stepPill}>
              <Text style={[styles.stepPillText, tabularNums]}>02</Text>
            </View>
            <Text style={styles.stepTitle}>Sprint Duration</Text>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.presetRow}>
              {DURATION_PRESETS.map((mins) => {
                const active = durationMinutes === mins;
                return (
                  <PressableScale
                    key={mins}
                    accessibilityRole="button"
                    accessibilityLabel={`${mins} minutes`}
                    accessibilityState={{ selected: active }}
                    onPress={() => applyMinutes(mins)}
                    scaleTo={0.96}
                    style={[
                      styles.presetChip,
                      active && styles.presetChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        tabularNums,
                        active && styles.presetTextActive,
                      ]}
                    >
                      {mins}m
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <View style={styles.stepperContainer}>
              <PressableScale
                accessibilityLabel="Decrease by 5 minutes"
                onPress={() => handleStepMinutes(-5)}
                scaleTo={0.95}
                style={styles.stepAdjustBtn}
              >
                <Text style={[styles.stepAdjustText, tabularNums]}>− 5m</Text>
              </PressableScale>

              <View style={styles.stepperCenter}>
                <TextInput
                  accessibilityLabel="Custom study minutes"
                  value={customMinutesText}
                  onChangeText={handleCustomMinutesChange}
                  keyboardType="number-pad"
                  returnKeyType="done"
                  placeholder="25"
                  placeholderTextColor={colors.textMuted}
                  keyboardAppearance={isDark ? 'dark' : 'light'}
                  maxLength={3}
                  style={[styles.stepperValueInput, tabularNums]}
                />
                <Text style={styles.stepperUnit}>min</Text>
              </View>

              <PressableScale
                accessibilityLabel="Increase by 5 minutes"
                onPress={() => handleStepMinutes(5)}
                scaleTo={0.95}
                style={styles.stepAdjustBtn}
              >
                <Text style={[styles.stepAdjustText, tabularNums]}>+ 5m</Text>
              </PressableScale>
            </View>

            {customMinutesText.length > 0 && !isDurationValid ? (
              <Text style={styles.durationError}>
                Enter a sprint length between 5 and 180 minutes.
              </Text>
            ) : (
              <Text style={styles.durationHint}>
                Adjustable in 5-minute steps from 5m up to 3 hours (180m).
              </Text>
            )}
          </View>

          {/* Step 3: Focus Mode & Shield */}
          <View style={styles.stepHeader}>
            <View style={styles.stepPill}>
              <Text style={[styles.stepPillText, tabularNums]}>03</Text>
            </View>
            <Text style={styles.stepTitle}>Focus Shield</Text>
          </View>

          <View style={styles.sectionCard}>
            {isPrefsError ? (
              <View style={styles.prefsErrorRow}>
                <Text style={styles.errorText}>
                  Could not sync Focus Mode preferences.
                </Text>
                <Button
                  label="Retry"
                  variant="secondary"
                  onPress={() => void refetchPrefs()}
                />
              </View>
            ) : (
              <View style={styles.shieldSummaryRow}>
                <View
                  style={[
                    styles.shieldDot,
                    (focusPrefs?.strict_mode_enabled ?? true)
                      ? styles.shieldDotActive
                      : styles.shieldDotMuted,
                  ]}
                />
                <View style={styles.shieldCopy}>
                  <Text style={styles.shieldStatusTitle}>
                    {(focusPrefs?.strict_mode_enabled ?? true)
                      ? 'Strict App Blocking Armed'
                      : 'Strict Blocking Paused'}
                  </Text>
                  <Text
                    style={styles.shieldSubtitle}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    Allowed:{' '}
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
              </View>
            )}

            <View style={styles.focusLinksRow}>
              <Button
                label="Whitelist Apps"
                variant="secondary"
                onPress={() => navigation.navigate('FocusWhitelist')}
                style={styles.halfBtn}
              />
              <Button
                label="OS Permissions"
                variant="secondary"
                onPress={() => navigation.navigate('FocusPermissions')}
                style={styles.halfBtn}
              />
            </View>
          </View>

          {/* Recent Study History */}
          <Text style={styles.historySectionLabel}>Recent Sessions</Text>
          <View style={styles.historyCard}>
            {isHistoryLoading ? (
              <Text style={styles.muted}>Loading sessions...</Text>
            ) : isHistoryError ? (
              <View style={styles.prefsErrorRow}>
                <Text style={styles.errorText}>
                  Unable to load study history.
                </Text>
                <Button
                  label="Retry History"
                  variant="secondary"
                  onPress={() => void refetchHistory()}
                />
              </View>
            ) : sessions.length === 0 ? (
              <Text style={styles.muted}>
                Completed focus sprints and quiz scores appear here.
              </Text>
            ) : (
              <>
                {sessions.map((session, index) => (
                  <View key={session.id}>
                    {index > 0 ? <View style={styles.rowDivider} /> : null}
                    <SessionHistoryRow
                      session={session}
                      onPress={handleOpenSession}
                    />
                  </View>
                ))}
                {sessions.length >= historyLimit ? (
                  <Button
                    label="Load More Sessions"
                    variant="secondary"
                    disabled={isOffline}
                    onPress={() => setHistoryLimit((n) => n + 20)}
                    style={styles.loadMoreBtn}
                  />
                ) : null}
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.pinnedFooter}>
        <Button
          label={ctaLabel}
          loading={startSession.isPending}
          disabled={isOffline || !isDurationValid || !hasRequiredMaterial}
          onPress={() => void handleStartSession()}
        />
      </View>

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
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    flex: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.md,
      marginBottom: spacing.xl,
    },
    headerCopy: {
      flex: 1,
      gap: spacing.xs,
    },
    title: {
      ...typography.title,
      fontSize: 26,
      color: colors.text,
    },
    subtitle: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
    },
    tutorChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 40,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tutorDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.primaryText,
    },
    tutorChipText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.text,
    },
    stepHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    stepPill: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    stepPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    stepTitle: {
      ...typography.heading,
      fontSize: 17,
      color: colors.text,
    },
    sectionCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.xl,
      gap: spacing.md,
    },
    segmentTrack: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 4,
      gap: 4,
    },
    segmentTab: {
      flex: 1,
      minHeight: 40,
      borderRadius: radii.sm,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    segmentTabActive: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segmentTabText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTabTextActive: {
      color: colors.text,
      fontWeight: '700',
    },
    noBottomMargin: {
      marginBottom: 0,
    },
    notesWrap: {
      gap: spacing.xs,
    },
    notesHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    notesLabel: {
      ...typography.label,
      color: colors.text,
    },
    notesCounter: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '400',
    },
    notesInput: {
      minHeight: 132,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      padding: spacing.md,
      fontSize: 14,
      lineHeight: 20,
      color: colors.text,
    },
    dropZone: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.lg,
      borderRadius: radii.lg,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.border,
      backgroundColor: colors.background,
      gap: spacing.xs,
    },
    dropIconFrame: {
      width: 36,
      height: 36,
      borderRadius: radii.sm,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      marginBottom: spacing.xs,
    },
    dropIconPage: {
      width: 14,
      height: 2,
      borderRadius: 1,
      backgroundColor: colors.primaryText,
    },
    dropIconLine: {
      width: 10,
      height: 2,
      borderRadius: 1,
      backgroundColor: colors.primaryText,
    },
    dropTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    dropSubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      textAlign: 'center',
      fontWeight: '400',
    },
    fileSelectedZone: {
      padding: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.primaryBorder,
      backgroundColor: colors.primarySoft,
      gap: spacing.md,
    },
    fileHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    fileTypeBadge: {
      minWidth: 44,
      height: 36,
      borderRadius: radii.sm,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    fileTypeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    fileMeta: {
      flex: 1,
      gap: 2,
    },
    fileName: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    fileSize: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    fileActionsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    fileActionBtn: {
      flex: 1,
      minHeight: 44,
      borderRadius: radii.sm,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fileRemoveBtn: {
      borderColor: colors.dangerBorder,
      backgroundColor: colors.dangerSoft,
    },
    fileChangeText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.text,
    },
    fileRemoveText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.dangerText,
    },
    presetRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    presetChip: {
      flex: 1,
      minHeight: 44,
      borderRadius: radii.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    presetChipActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
    },
    presetText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    presetTextActive: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    stepperContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      padding: spacing.xs,
    },
    stepAdjustBtn: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radii.sm,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepAdjustText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    stepperCenter: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    stepperValueInput: {
      minWidth: 48,
      textAlign: 'center',
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      paddingVertical: spacing.xs,
    },
    stepperUnit: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    durationHint: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    durationError: {
      ...typography.caption,
      color: colors.dangerText,
    },
    shieldSummaryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    shieldDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    shieldDotActive: {
      backgroundColor: colors.primaryText,
    },
    shieldDotMuted: {
      backgroundColor: colors.textMuted,
    },
    shieldCopy: {
      flex: 1,
      gap: 2,
    },
    shieldStatusTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    shieldSubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
      textTransform: 'capitalize',
    },
    focusLinksRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    halfBtn: {
      flex: 1,
    },
    prefsErrorRow: {
      gap: spacing.sm,
    },
    errorText: {
      ...typography.caption,
      color: colors.dangerText,
    },
    historySectionLabel: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textSecondary,
      letterSpacing: 0.4,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    historyCard: {
      ...hairline.card(colors),
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      marginBottom: spacing.md,
    },
    rowDivider: {
      ...hairline.divider(colors),
    },
    historyRow: {
      minHeight: 58,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.md,
      gap: spacing.md,
    },
    historyMeta: {
      flex: 1,
      gap: 2,
    },
    historyTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    historySubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    scorePill: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    scoreBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    muted: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
      paddingVertical: spacing.md,
    },
    loadMoreBtn: {
      marginTop: spacing.xs,
      marginBottom: spacing.sm,
    },
    pinnedFooter: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
    },
  });
