import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@features/auth';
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

import { CrisisHelplineBanner } from '../components/CrisisHelplineBanner';
import { ScaleSelector } from '../components/ScaleSelector';
import {
  useGenerateWellbeingReport,
  useSaveWellbeingLog,
  useWellbeingLogs,
  useWellbeingReports,
} from '../hooks/useWellbeing';
import {
  detectClientCrisisKeywords,
  getAdaptiveFollowUpQuestion,
  getLocalCalendarDate,
  WELLBEING_DISCLAIMER,
} from '../utils/wellbeingSafety';
import type { WellbeingStackParamList } from '../../../navigation/types';

const LazyWellbeingTrendChart = React.lazy(() =>
  import('../components/WellbeingTrendChart').then((mod) => ({
    default: mod.WellbeingTrendChart,
  })),
);

type Props = NativeStackScreenProps<WellbeingStackParamList, 'WellbeingHome'>;

function parseStrictSleepHours(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > 24) {
    return null;
  }
  return Math.round(value * 10) / 10;
}

export function WellbeingScreen({ navigation }: Props) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const {
    data: logsData,
    isLoading: isLogsLoading,
    isError: isLogsError,
    refetch: refetchLogs,
  } = useWellbeingLogs(userId, 14);
  const {
    data: reports = [],
    isError: isReportsError,
    refetch: refetchReports,
  } = useWellbeingReports(userId);
  const saveLog = useSaveWellbeingLog(userId, 14);
  const generateReport = useGenerateWellbeingReport(userId);

  const [moodScore, setMoodScore] = useState(3);
  const [sleepHoursText, setSleepHoursText] = useState('7');
  const [stressLevel, setStressLevel] = useState(3);
  const [energyLevel, setEnergyLevel] = useState(3);
  const [adaptiveScore, setAdaptiveScore] = useState(3);
  const [reflectionNote, setReflectionNote] = useState('');
  const [banner, setBanner] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);

  const parsedSleepHours = useMemo(
    () => parseStrictSleepHours(sleepHoursText),
    [sleepHoursText],
  );
  const effectiveSleepForPrompt = parsedSleepHours ?? 7;

  const adaptivePrompt = useMemo(
    () =>
      getAdaptiveFollowUpQuestion({
        moodScore,
        sleepHours: effectiveSleepForPrompt,
        stressLevel,
        energyLevel,
      }),
    [effectiveSleepForPrompt, energyLevel, moodScore, stressLevel],
  );

  // Reset adaptive rating when the adaptive follow-up question changes
  const prevQuestionRef = useRef(adaptivePrompt.question);
  useEffect(() => {
    if (prevQuestionRef.current !== adaptivePrompt.question) {
      prevQuestionRef.current = adaptivePrompt.question;
      setAdaptiveScore(3);
    }
  }, [adaptivePrompt.question]);

  const logs = logsData?.logs ?? [];
  const daysLogged = logsData?.daysLogged ?? 0;
  const latestLog = logs[0];
  const latestReport = reports[0];
  const todayLocalDate = getLocalCalendarDate();
  const hasTodayLog = logs.some((entry) => entry.logDate === todayLocalDate);

  const liveCrisisDetected = detectClientCrisisKeywords(reflectionNote);
  const persistentCrisisActive =
    liveCrisisDetected ||
    logs.some((entry) => entry.crisisKeywordFlagged) ||
    Boolean(latestReport?.crisis_flagged) ||
    latestReport?.screening_level === 'high_distress';

  const handleSaveCheckIn = async () => {
    if (saveLog.isPending || isOffline) {
      return;
    }

    setBanner(null);
    if (parsedSleepHours === null) {
      setBanner({
        tone: 'error',
        message: 'Enter valid sleep hours between 0 and 24 (e.g., 7.5).',
      });
      return;
    }

    try {
      const cleanReflection = sanitizePlainText(reflectionNote, 1000);
      await saveLog.mutateAsync({
        moodScore,
        sleepHours: parsedSleepHours,
        stressLevel,
        energyLevel,
        adaptiveQuestion: adaptivePrompt.question,
        adaptiveScore,
        // Send raw crisis-checked string so server runs pre-strip detection + sanitize
        reflectionNote: liveCrisisDetected
          ? reflectionNote.trim().slice(0, 1000)
          : cleanReflection || undefined,
      });
      setReflectionNote('');
      setBanner({
        tone: 'success',
        message:
          'Daily check-in encrypted and saved privately to your wellbeing log.',
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(err),
      });
    }
  };

  const handleGenerateReport = async () => {
    if (generateReport.isPending || isOffline) {
      return;
    }

    setBanner(null);
    try {
      const { report } = await generateReport.mutateAsync(14);
      navigation.navigate('WellbeingReport', { reportId: report.id });
    } catch (err) {
      setBanner({
        tone: 'error',
        message: redactErrorForUser(err),
      });
    }
  };

  return (
    <Screen>
      <Text style={styles.title} accessibilityRole="header">
        Student Wellbeing
      </Text>
      <Text style={styles.subtitle}>
        Encrypted daily check-ins, study-stress pattern tracking, and
        non-diagnostic wellness screenings.
      </Text>

      {persistentCrisisActive ? <CrisisHelplineBanner prominent /> : null}

      {banner ? (
        <StatusBanner message={banner.message} tone={banner.tone} />
      ) : null}

      {isLogsError || isReportsError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            message="Unable to load latest wellbeing logs or reports."
            tone="error"
          />
          <Button
            label="Retry Wellbeing Sync"
            variant="secondary"
            onPress={() => {
              if (isLogsError) void refetchLogs();
              if (isReportsError) void refetchReports();
            }}
            style={styles.retryButton}
          />
        </View>
      ) : null}

      {latestReport?.recommend_professional_support ? (
        <View style={styles.counselorAlertCard}>
          <Text style={styles.counselorAlertTitle}>
            Connect with a Counselor
          </Text>
          <Text style={styles.counselorAlertBody}>
            Your recent Wellbeing &amp; Stress Screening suggests talking with a
            verified counselor could be helpful.
          </Text>
          <Button
            label="Browse Verified Counselors"
            onPress={() => navigation.navigate('CounselorDirectory')}
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Daily Adaptive Check-In</Text>
        {hasTodayLog ? (
          <Text style={styles.savedNote}>
            Today’s check-in is saved — submitting again updates today’s entry.
          </Text>
        ) : null}

        <ScaleSelector
          label="1. Overall Mood"
          value={moodScore}
          onChange={setMoodScore}
          lowLabel="Very Low"
          highLabel="Great"
        />

        <Input
          label="2. Sleep Last Night (Hours)"
          value={sleepHoursText}
          onChangeText={setSleepHoursText}
          keyboardType="decimal-pad"
          placeholder="7.5"
          error={
            sleepHoursText.trim().length > 0 && parsedSleepHours === null
              ? 'Enter a number from 0 to 24 (e.g. 7.5)'
              : null
          }
        />

        <ScaleSelector
          label="3. Study Stress Level"
          value={stressLevel}
          onChange={setStressLevel}
          lowLabel="Calm"
          highLabel="Overwhelmed"
        />

        <ScaleSelector
          label="4. Energy Level"
          value={energyLevel}
          onChange={setEnergyLevel}
          lowLabel="Drained"
          highLabel="Energized"
        />

        <ScaleSelector
          label={`5. ${adaptivePrompt.question}`}
          value={adaptiveScore}
          onChange={setAdaptiveScore}
          lowLabel={adaptivePrompt.lowLabel}
          highLabel={adaptivePrompt.highLabel}
        />

        <Text style={styles.reflectionLabel}>
          Private Reflection (encrypted at rest)
        </Text>
        <TextInput
          accessibilityLabel="Private reflection note"
          style={styles.reflectionInput}
          multiline
          textAlignVertical="top"
          value={reflectionNote}
          onChangeText={setReflectionNote}
          placeholder="Optional note on how your study week feels…"
          placeholderTextColor={colors.textMuted}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          maxLength={1000}
        />

        <Button
          label={
            isOffline
              ? 'Offline — Cannot Sync Check-In'
              : hasTodayLog
                ? "Update Today's Encrypted Check-In"
                : 'Save Encrypted Check-In'
          }
          loading={saveLog.isPending}
          disabled={isOffline || parsedSleepHours === null}
          onPress={() => void handleSaveCheckIn()}
        />
      </View>

      {logs.length > 0 ? (
        <Suspense fallback={null}>
          <LazyWellbeingTrendChart logs={logs} />
        </Suspense>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Passive Study Pattern Signals</Text>
        {isLogsLoading ? (
          <Text style={styles.muted}>Loading pattern metrics…</Text>
        ) : isLogsError ? (
          <Text style={styles.muted}>
            Pattern metrics unavailable until connection returns.
          </Text>
        ) : (
          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>
                {latestLog?.lateNightStudyStreak ?? 0}
              </Text>
              <Text style={styles.metricLabel}>Late-Night Sessions (7d)</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>
                {latestLog?.skippedSessionsCount ?? 0}
              </Text>
              <Text style={styles.metricLabel}>Skipped Sessions (7d)</Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          7–14 Day Wellbeing &amp; Stress Screening
        </Text>
        <Text style={styles.body}>
          Check-ins logged in the last 14 days: {daysLogged} / 7 minimum
          required.
        </Text>

        <Button
          label={
            isOffline
              ? 'Offline — Reconnect to Generate Report'
              : daysLogged >= 7
                ? 'Generate Wellbeing & Stress Screening'
                : `Log ${Math.max(1, 7 - daysLogged)} More Day(s) to Unlock`
          }
          loading={generateReport.isPending}
          disabled={daysLogged < 7 || isOffline || isLogsError}
          onPress={() => void handleGenerateReport()}
          style={styles.reportButton}
        />

        {latestReport ? (
          <Button
            label="View Latest Screening Report"
            variant="secondary"
            onPress={() =>
              navigation.navigate('WellbeingReport', {
                reportId: latestReport.id,
              })
            }
          />
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Counselor Support Directory</Text>
        <Text style={styles.body}>
          Filter verified student counselors by language, fee, and availability.
        </Text>
        <Button
          label="Connect with a Counselor"
          variant="secondary"
          onPress={() => navigation.navigate('CounselorDirectory')}
        />
      </View>

      {!persistentCrisisActive ? (
        <CrisisHelplineBanner prominent={false} />
      ) : null}

      <Text style={styles.disclaimer}>{WELLBEING_DISCLAIMER}</Text>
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
    errorBox: {
      marginBottom: spacing.md,
    },
    retryButton: {
      marginBottom: spacing.sm,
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
    savedNote: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.successText,
      backgroundColor: colors.successSoft,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.sm,
      marginBottom: spacing.md,
    },
    body: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
      marginBottom: spacing.md,
    },
    counselorAlertCard: {
      backgroundColor: colors.primarySoft,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      marginBottom: spacing.lg,
    },
    counselorAlertTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.primaryText,
      marginBottom: spacing.xs,
    },
    counselorAlertBody: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.text,
      marginBottom: spacing.md,
    },
    reflectionLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    reflectionInput: {
      minHeight: 90,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      padding: spacing.md,
      fontSize: 14,
      color: colors.text,
      marginBottom: spacing.lg,
    },
    metricsRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    metricBox: {
      flex: 1,
      backgroundColor: colors.background,
      borderRadius: radii.md,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    metricValue: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.primaryText,
    },
    metricLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: 4,
    },
    muted: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    reportButton: {
      marginBottom: spacing.sm,
    },
    disclaimer: {
      fontSize: 11,
      lineHeight: 16,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: spacing.lg,
    },
  });
