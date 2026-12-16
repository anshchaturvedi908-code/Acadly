import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@features/auth';
import { useIsOffline } from '@shared/api';
import { redactErrorForUser, sanitizePlainText } from '@shared/security';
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

const MOOD_STEPS = ['Low', 'Down', 'Steady', 'Good', 'Great'] as const;
const STRESS_STEPS = [
  'Calm',
  'Mild',
  'Moderate',
  'High',
  'Overloaded',
] as const;
const ENERGY_STEPS = [
  'Drained',
  'Tired',
  'Balanced',
  'Alert',
  'Energized',
] as const;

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
  const [sleepHoursText, setSleepHoursText] = useState('7.5');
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
  const effectiveSleepForPrompt = parsedSleepHours ?? 7.5;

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

  const logs = logsData?.logs ?? [];
  const daysLogged = logsData?.daysLogged ?? 0;
  const latestLog = logs[0];
  const latestReport = reports[0];
  const todayLocalDate = getLocalCalendarDate();
  const todayLog = logs.find((entry) => entry.logDate === todayLocalDate);
  const hasTodayLog = Boolean(todayLog);

  // Prefill today's check-in inputs cleanly on initial load without wiping user edits
  const hydratedTodayRef = useRef<string | null>(null);
  useEffect(() => {
    if (!todayLog) {
      return;
    }
    const stamp = `${todayLog.logDate}:${todayLog.id}`;
    if (hydratedTodayRef.current === stamp) {
      return;
    }
    hydratedTodayRef.current = stamp;
    setMoodScore(todayLog.moodScore);
    setSleepHoursText(String(todayLog.sleepHours));
    setStressLevel(todayLog.stressLevel);
    setEnergyLevel(todayLog.energyLevel);
    if (todayLog.adaptiveScore !== null) {
      setAdaptiveScore(todayLog.adaptiveScore);
    }
    setReflectionNote(todayLog.reflectionNote ?? '');
  }, [todayLog]);

  const liveCrisisDetected = detectClientCrisisKeywords(reflectionNote);
  const persistentCrisisActive =
    liveCrisisDetected ||
    logs.some((entry) => entry.crisisKeywordFlagged) ||
    Boolean(latestReport?.crisis_flagged) ||
    latestReport?.screening_level === 'high_distress';

  const handleStepSleep = (delta: number) => {
    const base = parsedSleepHours ?? 7.5;
    const next = Math.max(0, Math.min(24, Math.round((base + delta) * 2) / 2));
    setSleepHoursText(next % 1 === 0 ? `${next}` : next.toFixed(1));
  };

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
        reflectionNote: cleanReflection || undefined,
      });
      setReflectionNote(cleanReflection);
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

  const hasSleepError =
    sleepHoursText.trim().length > 0 && parsedSleepHours === null;

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Student Wellbeing
        </Text>
        <Text style={styles.subtitle}>
          Private encrypted reflection journal, study-stress patterns, and
          non-diagnostic wellness screenings.
        </Text>
      </View>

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
            Supportive Care Recommended
          </Text>
          <Text style={styles.counselorAlertBody}>
            Your recent screening suggests connecting with a verified student
            counselor could be helpful.
          </Text>
          <Button
            label="Browse Verified Counselors"
            onPress={() => navigation.navigate('CounselorDirectory')}
          />
        </View>
      ) : null}

      {/* Daily Check-In Studio Card */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.cardTitle}>Daily Reflection</Text>
            <Text style={styles.cardDateCaption}>{todayLocalDate}</Text>
          </View>
          {hasTodayLog ? (
            <View style={styles.savedPill}>
              <Text style={styles.savedPillText}>Logged Today</Text>
            </View>
          ) : null}
        </View>

        <ScaleSelector
          label="1. Overall Mood"
          value={moodScore}
          onChange={setMoodScore}
          lowLabel="Very Low"
          highLabel="Great"
          stepLabels={MOOD_STEPS}
          tone="primary"
        />

        {/* Tactile Sleep Stepper (0-24 hrs) */}
        <View style={styles.sleepBlock}>
          <View style={styles.sleepLabelRow}>
            <Text style={styles.sectionLabel}>2. Sleep Last Night</Text>
            <Text style={styles.sleepRangeHint}>0 – 24 hrs</Text>
          </View>

          <View
            style={[
              styles.sleepStepperCard,
              hasSleepError && styles.sleepStepperError,
            ]}
          >
            <PressableScale
              accessibilityLabel="Decrease sleep by 0.5 hours"
              onPress={() => handleStepSleep(-0.5)}
              scaleTo={0.94}
              style={styles.sleepStepBtn}
            >
              <Text style={[styles.sleepStepText, tabularNums]}>− 0.5</Text>
            </PressableScale>

            <View style={styles.sleepReadout}>
              <TextInput
                accessibilityLabel="Sleep hours last night"
                value={sleepHoursText}
                onChangeText={setSleepHoursText}
                keyboardType="decimal-pad"
                returnKeyType="done"
                placeholder="7.5"
                placeholderTextColor={colors.textMuted}
                keyboardAppearance={isDark ? 'dark' : 'light'}
                maxLength={5}
                style={[styles.sleepInputValue, tabularNums]}
              />
              <Text style={styles.sleepUnit}>hrs</Text>
            </View>

            <PressableScale
              accessibilityLabel="Increase sleep by 0.5 hours"
              onPress={() => handleStepSleep(0.5)}
              scaleTo={0.94}
              style={styles.sleepStepBtn}
            >
              <Text style={[styles.sleepStepText, tabularNums]}>+ 0.5</Text>
            </PressableScale>
          </View>

          {hasSleepError ? (
            <Text style={styles.errorCaption} accessibilityRole="alert">
              Enter a number from 0 to 24 (for example, 7.5).
            </Text>
          ) : null}
        </View>

        <ScaleSelector
          label="3. Study Stress"
          value={stressLevel}
          onChange={setStressLevel}
          lowLabel="Calm"
          highLabel="Overwhelmed"
          stepLabels={STRESS_STEPS}
          tone="warm"
        />

        <ScaleSelector
          label="4. Energy Level"
          value={energyLevel}
          onChange={setEnergyLevel}
          lowLabel="Drained"
          highLabel="Energized"
          stepLabels={ENERGY_STEPS}
          tone="primary"
        />

        {/* Warm Editorial Callout for Question 5 */}
        <View style={styles.adaptiveCallout}>
          <Text style={styles.adaptiveEyebrow}>Adaptive Follow-Up · Q5</Text>
          <Text style={styles.adaptivePromptText}>
            {adaptivePrompt.question}
          </Text>
          <ScaleSelector
            label="Your response"
            value={adaptiveScore}
            onChange={setAdaptiveScore}
            lowLabel={adaptivePrompt.lowLabel}
            highLabel={adaptivePrompt.highLabel}
            tone="warm"
            compactBottom
          />
        </View>

        {/* Stationery Journal Note */}
        <View style={styles.journalCard}>
          <View style={styles.journalHeader}>
            <Text style={styles.journalTitle}>Private Reflection</Text>
            <Text style={styles.journalEncryptedTag}>Encrypted</Text>
          </View>
          <TextInput
            accessibilityLabel="Private reflection note"
            style={styles.journalInput}
            multiline
            textAlignVertical="top"
            value={reflectionNote}
            onChangeText={setReflectionNote}
            placeholder="Write freely about how your study rhythm or focus feels today..."
            placeholderTextColor={colors.textMuted}
            keyboardAppearance={isDark ? 'dark' : 'light'}
            maxLength={1000}
          />
          <View style={styles.journalFooter}>
            <Text style={styles.journalCue}>Only readable by your account</Text>
            <Text style={[styles.journalCount, tabularNums]}>
              {reflectionNote.length} / 1000
            </Text>
          </View>
        </View>

        <Button
          label={
            isOffline
              ? 'Offline · Cannot Sync Check-In'
              : hasTodayLog
                ? "Update Today's Check-In"
                : 'Save Private Check-In'
          }
          loading={saveLog.isPending}
          disabled={isOffline || parsedSleepHours === null}
          onPress={() => void handleSaveCheckIn()}
        />
      </View>

      {/* 14-Day Visualization & Unlock Progress */}
      <Suspense
        fallback={
          <View style={styles.chartSkeleton}>
            <SkeletonBox width="52%" height={18} borderRadius={radii.sm} />
            <SkeletonBox width="100%" height={108} borderRadius={radii.md} />
          </View>
        }
      >
        <LazyWellbeingTrendChart logs={logs} daysLogged={daysLogged} />
      </Suspense>

      {/* Understated Non-Judgmental Passive Signals */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Gentle Pattern Signals</Text>
        <Text style={styles.passiveSubtitle}>
          Observed automatically over the past 7 days to support balance—never
          judged or penalized.
        </Text>
        {isLogsLoading ? (
          <View style={styles.chipRow}>
            <SkeletonBox width="48%" height={56} borderRadius={radii.md} />
            <SkeletonBox width="48%" height={56} borderRadius={radii.md} />
          </View>
        ) : isLogsError ? (
          <Text style={styles.muted}>
            Pattern signals are unavailable until connection returns.
          </Text>
        ) : (
          <View style={styles.chipRow}>
            <View style={styles.insightChip}>
              <Text style={[styles.insightValue, tabularNums]}>
                {latestLog?.lateNightStudyStreak ?? 0}d
              </Text>
              <Text style={styles.insightLabel}>Late-night study streak</Text>
            </View>
            <View style={styles.insightChip}>
              <Text style={[styles.insightValue, tabularNums]}>
                {latestLog?.skippedSessionsCount ?? 0}
              </Text>
              <Text style={styles.insightLabel}>Skipped sprints (7d)</Text>
            </View>
          </View>
        )}
      </View>

      {/* 7-14 Day AI Screening Digest Card */}
      <View style={styles.card}>
        <View style={[styles.cardHeaderRow, styles.compactHeaderRow]}>
          <Text style={styles.cardTitle}>7–14 Day Wellness Screening</Text>
          <View style={styles.daysBadge}>
            <Text style={[styles.daysBadgeText, tabularNums]}>
              {daysLogged} / 7 days
            </Text>
          </View>
        </View>
        <Text style={styles.body}>
          Synthesizes mood, sleep, and study stress themes across your check-ins
          into a calm, non-diagnostic summary.
        </Text>

        <Button
          label={
            isOffline
              ? 'Offline · Reconnect to Generate'
              : daysLogged >= 7
                ? 'Generate Wellness Screening'
                : `Log ${Math.max(1, 7 - daysLogged)} More Day(s) to Unlock`
          }
          loading={generateReport.isPending}
          disabled={daysLogged < 7 || isOffline || isLogsError}
          onPress={() => void handleGenerateReport()}
          style={styles.reportButton}
        />

        {latestReport ? (
          <Button
            label="Open Latest Screening Digest"
            variant="secondary"
            onPress={() =>
              navigation.navigate('WellbeingReport', {
                reportId: latestReport.id,
              })
            }
          />
        ) : null}
      </View>

      {/* Counselor Directory */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Counselor Support Directory</Text>
        <Text style={styles.body}>
          Browse verified student counselors by language, fee tier, and open
          windows.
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
    header: {
      marginBottom: spacing.xl,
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
    errorBox: {
      marginBottom: spacing.md,
    },
    retryButton: {
      marginBottom: spacing.sm,
    },
    card: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.lg,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    compactHeaderRow: {
      marginBottom: spacing.xs,
    },
    cardTitle: {
      ...typography.heading,
      fontSize: 17,
      color: colors.text,
    },
    cardDateCaption: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
      fontWeight: '400',
    },
    savedPill: {
      backgroundColor: colors.successSoft,
      borderWidth: 1,
      borderColor: colors.successBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    savedPillText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.successText,
    },
    sectionLabel: {
      ...typography.label,
      fontSize: 14,
      color: colors.text,
    },
    sleepBlock: {
      marginBottom: spacing.xl,
      gap: spacing.sm,
    },
    sleepLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sleepRangeHint: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '400',
    },
    sleepStepperCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      padding: spacing.xs,
      gap: spacing.sm,
    },
    sleepStepperError: {
      borderColor: colors.dangerText,
      backgroundColor: colors.dangerSoft,
    },
    sleepStepBtn: {
      minHeight: 44,
      minWidth: 68,
      paddingHorizontal: spacing.md,
      borderRadius: radii.sm,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sleepStepText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    sleepReadout: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'center',
      gap: 6,
    },
    sleepInputValue: {
      minWidth: 52,
      textAlign: 'center',
      fontSize: 28,
      fontWeight: '700',
      color: colors.text,
      paddingVertical: 2,
    },
    sleepUnit: {
      ...typography.subheading,
      fontSize: 15,
      color: colors.textSecondary,
    },
    errorCaption: {
      ...typography.caption,
      color: colors.dangerText,
    },
    adaptiveCallout: {
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderLeftWidth: 3,
      borderLeftColor: colors.accent,
      borderRadius: radii.md,
      padding: spacing.lg,
      marginBottom: spacing.xl,
      gap: spacing.sm,
    },
    adaptiveEyebrow: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accentText,
      letterSpacing: 0.3,
    },
    adaptivePromptText: {
      ...typography.subheading,
      fontSize: 14,
      lineHeight: 20,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    journalCard: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      marginBottom: spacing.lg,
      overflow: 'hidden',
    },
    journalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
    },
    journalTitle: {
      ...typography.label,
      color: colors.text,
    },
    journalEncryptedTag: {
      ...typography.caption,
      fontSize: 11,
      color: colors.primaryText,
    },
    journalInput: {
      minHeight: 112,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 15,
      lineHeight: 22,
      color: colors.text,
    },
    journalFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    journalCue: {
      ...typography.caption,
      fontSize: 11,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    journalCount: {
      ...typography.caption,
      fontSize: 11,
      color: colors.textMuted,
    },
    counselorAlertCard: {
      backgroundColor: colors.primarySoft,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      marginBottom: spacing.lg,
      gap: spacing.xs,
    },
    counselorAlertTitle: {
      ...typography.subheading,
      color: colors.primaryText,
    },
    counselorAlertBody: {
      ...typography.body,
      fontSize: 13.5,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    passiveSubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
      lineHeight: 18,
      marginTop: spacing.xs,
      marginBottom: spacing.md,
    },
    chipRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    insightChip: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      gap: 2,
    },
    insightValue: {
      fontSize: 22,
      fontWeight: '700',
      color: colors.text,
    },
    insightLabel: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    daysBadge: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    daysBadgeText: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    body: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
      marginTop: spacing.xs,
      marginBottom: spacing.md,
    },
    muted: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
    },
    reportButton: {
      marginBottom: spacing.sm,
    },
    disclaimer: {
      ...typography.caption,
      fontSize: 11.5,
      lineHeight: 17,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: spacing.lg,
      fontWeight: '400',
    },
    chartSkeleton: {
      ...hairline.card(colors),
      padding: spacing.lg,
      gap: spacing.md,
      marginBottom: spacing.lg,
    },
  });
