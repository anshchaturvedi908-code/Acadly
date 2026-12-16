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

function formatFocusTotal(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}h ${pad(mins)}m`;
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

  const isRunning = session.status === 'active' && !isExpiredActive;
  const isQuizPending = session.status === 'quiz_ready' || isExpiredActive;

  const statusLabel = isExpiredActive
    ? 'Quiz ready'
    : SESSION_STATUS_LABELS[session.status];

  const badgeText =
    session.quiz_score !== null
      ? `${session.quiz_score}/10`
      : session.status === 'abandoned'
        ? 'Ended'
        : isRunning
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
      <View
        style={[
          styles.statusBar,
          isRunning
            ? styles.statusBarLive
            : isQuizPending
              ? styles.statusBarAccent
              : session.status === 'completed'
                ? styles.statusBarDone
                : styles.statusBarMuted,
        ]}
      />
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
      <View
        style={[
          styles.scorePill,
          isQuizPending && styles.scorePillAccent,
          session.status === 'abandoned' && styles.scorePillMuted,
        ]}
      >
        <Text
          style={[
            styles.scoreBadgeText,
            tabularNums,
            isQuizPending && styles.scoreBadgeTextAccent,
            session.status === 'abandoned' && styles.scoreBadgeTextMuted,
          ]}
        >
          {badgeText}
        </Text>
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

  const dashboardMetrics = useMemo(() => {
    const sprintSessions = sessions.filter((s) => s.status !== 'setup');
    const loggedMinutes = sprintSessions.reduce((total, s) => {
      if (s.status === 'completed' || s.status === 'quiz_ready') {
        return total + (s.duration_minutes || 0);
      }
      return total;
    }, 0);
    const scored = sprintSessions.filter((s) => s.quiz_score !== null);
    const avgScore =
      scored.length > 0
        ? (
            scored.reduce((sum, s) => sum + (s.quiz_score ?? 0), 0) /
            scored.length
          ).toFixed(1)
        : null;

    return {
      loggedMinutes,
      sprintCount: sprintSessions.length,
      avgScore,
    };
  }, [sessions]);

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

  const strictShieldEnabled = focusPrefs?.strict_mode_enabled ?? true;

  const ctaLabel = isOffline
    ? 'Offline · Reconnect to Start'
    : !isDurationValid
      ? 'Enter Duration (5–180 min)'
      : !hasRequiredMaterial
        ? 'Add Study Material Above'
        : `Start Focus Sprint (${durationMinutes}m)`;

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
          {/* YPT-Style Focus Studio Hero Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroTrackTag}>
                <View style={styles.heroLiveDot} />
                <Text
                  style={styles.heroTrackText}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {profile?.study_niche ?? 'Focus AI Studio'}
                </Text>
              </View>

              <PressableScale
                accessibilityLabel="Open AI Study Tutor"
                hitSlop={4}
                onPress={tutor.openTutor}
                scaleTo={0.96}
                style={styles.heroTutorBtn}
              >
                <View style={styles.tutorDot} />
                <Text style={styles.heroTutorText}>AI Tutor</Text>
              </PressableScale>
            </View>

            <View style={styles.heroMetricBlock}>
              <Text style={styles.heroEyebrow} accessibilityRole="header">
                FOCUS LOGGED
              </Text>
              <Text style={[styles.heroTimerReadout, tabularNums]}>
                {formatFocusTotal(dashboardMetrics.loggedMinutes)}
              </Text>
              <Text style={styles.heroSubcopy}>
                Deep focus sprint + 10-question AI comprehension check
              </Text>
            </View>

            {/* 3-Column Bento Telemetry */}
            <View style={styles.heroBentoRow}>
              <View style={styles.heroBentoItem}>
                <Text style={styles.heroBentoLabel}>Sprints</Text>
                <Text style={[styles.heroBentoValue, tabularNums]}>
                  {dashboardMetrics.sprintCount}
                </Text>
              </View>
              <View style={styles.heroBentoDivider} />
              <View style={styles.heroBentoItem}>
                <Text style={styles.heroBentoLabel}>Avg Quiz</Text>
                <Text style={[styles.heroBentoAccent, tabularNums]}>
                  {dashboardMetrics.avgScore
                    ? `${dashboardMetrics.avgScore}/10`
                    : '--'}
                </Text>
              </View>
              <View style={styles.heroBentoDivider} />
              <View style={styles.heroBentoItem}>
                <Text style={styles.heroBentoLabel}>Shield</Text>
                <Text style={styles.heroBentoValue}>
                  {strictShieldEnabled ? 'Armed' : 'Paused'}
                </Text>
              </View>
            </View>

            {activeRunningSession ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`Resume active session ${activeRunningSession.title}`}
                onPress={() =>
                  navigation.navigate('StudySessionTimer', {
                    sessionId: activeRunningSession.id,
                  })
                }
                scaleTo={0.98}
                style={styles.resumeStrip}
              >
                <View style={styles.resumeCopy}>
                  <Text style={styles.resumeEyebrow}>LIVE SPRINT ACTIVE</Text>
                  <Text
                    style={styles.resumeTitle}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {activeRunningSession.title}
                  </Text>
                </View>
                <View style={styles.resumePill}>
                  <Text style={styles.resumePillText}>Resume</Text>
                </View>
              </PressableScale>
            ) : null}
          </View>

          {error ? <StatusBanner message={error} tone="error" /> : null}

          {/* Bento Sprint Composer */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionEyebrow}>NEW FOCUS SPRINT</Text>
            <Text style={[styles.sectionMeta, tabularNums]}>
              {durationMinutes ? `${durationMinutes} min target` : '5–180 min'}
            </Text>
          </View>

          <View style={styles.voiceTutorWrap}>
            <VoiceTutorCard
              userId={userId}
              aiTutorName={profile?.ai_tutor_name ?? 'Anti-Gravity'}
              isOffline={isOffline}
              tutorBusy={tutor.sending || tutor.attachingDocument}
              askQuestion={tutor.sendVoicePrompt}
            />
          </View>

          {/* Step 1: Study Material */}
          <View style={styles.stepHeader}>
            <View style={styles.stepPill}>
              <Text style={[styles.stepPillText, tabularNums]}>01</Text>
            </View>
            <Text style={styles.stepTitle}>Study Material</Text>
          </View>

          <View style={styles.composerCard}>
            <View style={styles.segmentTrack} accessibilityRole="tablist">
              {(
                [
                  { id: 'topic', label: 'Topic' },
                  { id: 'notes', label: 'Notes' },
                  { id: 'file', label: 'File' },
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
              containerStyle={styles.noBottomMargin}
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

            <View style={styles.cardDivider} />

            {/* Duration Presets + Fine Stepper */}
            <View style={styles.durationBlock}>
              <Text style={styles.subLabel}>Duration</Text>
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
              ) : null}
            </View>
          </View>

          {/* Compact Focus Shield Strip */}
          <View style={styles.shieldCard}>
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
              <>
                <View style={styles.shieldSummaryRow}>
                  <View
                    style={[
                      styles.shieldDot,
                      strictShieldEnabled
                        ? styles.shieldDotActive
                        : styles.shieldDotMuted,
                    ]}
                  />
                  <View style={styles.shieldCopy}>
                    <Text style={styles.shieldStatusTitle}>
                      {strictShieldEnabled
                        ? 'Focus Shield Armed'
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

                <View style={styles.focusLinksRow}>
                  <Button
                    label="Whitelist"
                    variant="secondary"
                    onPress={() => navigation.navigate('FocusWhitelist')}
                    style={styles.halfBtn}
                  />
                  <Button
                    label="Permissions"
                    variant="secondary"
                    onPress={() => navigation.navigate('FocusPermissions')}
                    style={styles.halfBtn}
                  />
                </View>
              </>
            )}
          </View>

          {/* YPT-Style Study Log */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionEyebrow}>RECENT STUDY LOG</Text>
            <Text style={[styles.sectionMeta, tabularNums]}>
              {sessions.length} entries
            </Text>
          </View>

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
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
    },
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
    heroTrackTag: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
    },
    heroLiveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.timerCardAccent,
    },
    heroTrackText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    heroTutorBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 34,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
    },
    tutorDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.timerCardAccent,
    },
    heroTutorText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroMetricBlock: {
      alignItems: 'center',
      paddingVertical: spacing.xs,
      gap: 4,
    },
    heroEyebrow: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '700',
      letterSpacing: 1.2,
      color: colors.timerCardLabel,
    },
    heroTimerReadout: {
      fontSize: 40,
      lineHeight: 46,
      fontWeight: '700',
      letterSpacing: -1.1,
      color: colors.timerCardText,
    },
    heroSubcopy: {
      fontSize: 12,
      lineHeight: 16,
      color: colors.timerCardLabel,
      textAlign: 'center',
    },
    heroBentoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: colors.timerCardBorder,
      paddingTop: spacing.md,
    },
    heroBentoItem: {
      flex: 1,
      alignItems: 'center',
      gap: 2,
    },
    heroBentoDivider: {
      width: 1,
      height: 26,
      backgroundColor: colors.timerCardBorder,
    },
    heroBentoLabel: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '500',
      color: colors.timerCardLabel,
    },
    heroBentoValue: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    heroBentoAccent: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    resumeStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    resumeCopy: {
      flex: 1,
      gap: 2,
    },
    resumeEyebrow: {
      fontSize: 10,
      lineHeight: 13,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.timerCardAccent,
    },
    resumeTitle: {
      fontSize: 14,
      lineHeight: 19,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    resumePill: {
      backgroundColor: colors.primary,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
    },
    resumePillText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.onPrimary,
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
    voiceTutorWrap: {
      marginBottom: spacing.md,
    },
    stepHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    stepPill: {
      minWidth: 32,
      height: 32,
      borderRadius: radii.pill,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepPillText: {
      ...typography.caption,
      color: colors.primaryText,
      fontWeight: '700',
    },
    stepTitle: {
      ...typography.subheading,
      fontSize: 15,
      color: colors.text,
    },
    composerCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.md,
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
      minHeight: 38,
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
      minHeight: 120,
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
      paddingVertical: spacing.lg,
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
      minHeight: 42,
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
    cardDivider: {
      ...hairline.divider(colors),
    },
    durationBlock: {
      gap: spacing.sm,
    },
    subLabel: {
      ...typography.label,
      color: colors.text,
    },
    presetRow: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    presetChip: {
      flex: 1,
      minHeight: 40,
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
      minHeight: 40,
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
      minWidth: 44,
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
    durationError: {
      ...typography.caption,
      color: colors.dangerText,
    },
    shieldCard: {
      ...hairline.card(colors),
      padding: spacing.md,
      marginBottom: spacing.lg,
      gap: spacing.md,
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
    historyCard: {
      ...hairline.card(colors),
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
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
    statusBar: {
      width: 3.5,
      height: 30,
      borderRadius: radii.pill,
    },
    statusBarLive: {
      backgroundColor: colors.timerCardAccent,
    },
    statusBarAccent: {
      backgroundColor: colors.accent,
    },
    statusBarDone: {
      backgroundColor: colors.primaryText,
    },
    statusBarMuted: {
      backgroundColor: colors.border,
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
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    scorePillAccent: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    scorePillMuted: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    scoreBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryText,
    },
    scoreBadgeTextAccent: {
      color: colors.accentText,
    },
    scoreBadgeTextMuted: {
      color: colors.textSecondary,
    },
    muted: {
      ...typography.body,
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
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
  });