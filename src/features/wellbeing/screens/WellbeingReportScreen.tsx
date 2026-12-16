import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@features/auth';
import { isUuid } from '@shared/security';
import {
  Button,
  hairline,
  radii,
  Screen,
  SkeletonBox,
  spacing,
  StatusBanner,
  tabularNums,
  type ThemeColors,
  typography,
  useThemeStyles,
} from '@shared/ui';

import { CrisisHelplineBanner } from '../components/CrisisHelplineBanner';
import {
  useWellbeingReportById,
  useWellbeingReports,
} from '../hooks/useWellbeing';
import { WELLBEING_DISCLAIMER } from '../utils/wellbeingSafety';
import type { WellbeingStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<WellbeingStackParamList, 'WellbeingReport'>;

const LEVEL_META: Record<
  string,
  { pill: string; summary: string; tone: 'low' | 'moderate' | 'elevated' | 'urgent' }
> = {
  low: {
    pill: 'Low Distress',
    summary: 'Your recent check-ins show steady balance across sleep, mood, and workload.',
    tone: 'low',
  },
  moderate: {
    pill: 'Moderate Stress',
    summary: 'Noticeable study strain appeared on several days; gentle pacing helps prevent buildup.',
    tone: 'moderate',
  },
  elevated: {
    pill: 'Elevated Stress',
    summary: 'Sustained stress or fatigue themes suggest lightening your schedule and seeking support.',
    tone: 'elevated',
  },
  high_distress: {
    pill: 'High Distress · Support Recommended',
    summary: 'Significant distress themes were flagged. Reaching out to a counselor or helpline is strongly encouraged.',
    tone: 'urgent',
  },
};

export function WellbeingReportScreen({ route, navigation }: Props) {
  const styles = useThemeStyles(createStyles);
  const rawReportId = route.params?.reportId ?? '';
  const reportId = isUuid(rawReportId) ? rawReportId.trim() : '';
  const { userId } = useAuth();
  const {
    data: reports = [],
    isLoading: isListLoading,
    isError: isListError,
    refetch: refetchList,
  } = useWellbeingReports(userId);
  const cachedMatch = reports.find((r) => r.id === reportId);

  const {
    data: fetchedMatch,
    isLoading: isSingleLoading,
    isError: isSingleError,
    refetch: refetchSingle,
  } = useWellbeingReportById(cachedMatch ? '' : reportId, userId);

  const report = cachedMatch ?? fetchedMatch ?? null;

  const goBackSafe = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('WellbeingHome');
    }
  };

  if (!reportId) {
    return (
      <Screen>
        <Text style={styles.title} accessibilityRole="header">
          Wellbeing Digest
        </Text>
        <StatusBanner message="Invalid screening report link." tone="error" />
        <Button label="Back to Wellbeing" onPress={goBackSafe} />
      </Screen>
    );
  }

  if (!report && (isListLoading || isSingleLoading)) {
    return (
      <Screen>
        <View style={styles.skeletonStack}>
          <SkeletonBox width="58%" height={26} borderRadius={radii.sm} />
          <SkeletonBox width="78%" height={14} borderRadius={radii.sm} />
          <View style={styles.card}>
            <SkeletonBox width={128} height={24} borderRadius={radii.pill} />
            <SkeletonBox width="100%" height={18} borderRadius={radii.sm} />
            <SkeletonBox width="84%" height={14} borderRadius={radii.sm} />
          </View>
          <View style={styles.card}>
            <SkeletonBox width="48%" height={16} borderRadius={radii.sm} />
            <SkeletonBox width="100%" height={48} borderRadius={radii.sm} />
          </View>
        </View>
      </Screen>
    );
  }

  if (!report && (isListError || isSingleError)) {
    return (
      <Screen>
        <Text style={styles.title} accessibilityRole="header">
          Wellbeing Digest
        </Text>
        <StatusBanner
          message="Unable to load screening report. Check your connection and retry."
          tone="error"
        />
        <Button
          label="Retry"
          onPress={() => {
            void refetchList();
            void refetchSingle();
          }}
          style={styles.backSpacing}
        />
        <Button label="Back to Wellbeing" variant="secondary" onPress={goBackSafe} />
      </Screen>
    );
  }

  if (!report) {
    return (
      <Screen>
        <Text style={styles.title} accessibilityRole="header">
          Wellbeing Digest
        </Text>
        <Text style={styles.body}>Report not found.</Text>
        <Button label="Back to Wellbeing" onPress={goBackSafe} />
      </Screen>
    );
  }

  const isUrgent =
    report.crisis_flagged || report.screening_level === 'high_distress';
  const levelInfo = LEVEL_META[report.screening_level] ?? {
    pill: report.screening_level,
    summary: 'Non-diagnostic summary of your recent check-ins.',
    tone: isUrgent ? 'urgent' : 'moderate',
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title} accessibilityRole="header">
            Wellness Digest
          </Text>
          <Text style={[styles.subtitle, tabularNums]}>
            {report.window_start_date} – {report.window_end_date} ·{' '}
            {report.days_analyzed} days analyzed
          </Text>
        </View>
        <Button label="Back" variant="ghost" onPress={goBackSafe} />
      </View>

      {isUrgent ? <CrisisHelplineBanner prominent /> : null}

      <View
        style={[
          styles.digestCard,
          levelInfo.tone === 'urgent' && styles.digestUrgentBorder,
        ]}
      >
        <Text style={styles.digestEyebrow}>Non-Diagnostic Screening</Text>
        <View
          style={[
            styles.statusPill,
            levelInfo.tone === 'low'
              ? styles.pillLow
              : levelInfo.tone === 'elevated'
                ? styles.pillElevated
                : levelInfo.tone === 'urgent'
                  ? styles.pillUrgent
                  : styles.pillModerate,
          ]}
        >
          <Text
            style={[
              styles.statusPillText,
              levelInfo.tone === 'low'
                ? styles.pillTextLow
                : levelInfo.tone === 'elevated'
                  ? styles.pillTextElevated
                  : levelInfo.tone === 'urgent'
                    ? styles.pillTextUrgent
                    : styles.pillTextModerate,
            ]}
          >
            {levelInfo.pill}
          </Text>
        </View>
        <Text style={styles.body}>{levelInfo.summary}</Text>
      </View>

      {report.recommend_professional_support ? (
        <View style={styles.counselorCta}>
          <Text style={styles.ctaTitle}>Connect with a Counselor</Text>
          <Text style={styles.body}>
            Speaking with a qualified counselor can offer structured tools and a
            safe space alongside your studies.
          </Text>
          <Button
            label="Find a Verified Counselor"
            onPress={() => navigation.navigate('CounselorDirectory')}
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardEyebrow}>PHQ-9 Context</Text>
        <Text style={styles.cardTitle}>Mood &amp; Energy Themes</Text>
        <Text style={styles.body}>{report.phq9_theme_summary}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardEyebrow}>GAD-7 Context</Text>
        <Text style={styles.cardTitle}>Stress &amp; Worry Themes</Text>
        <Text style={styles.body}>{report.gad7_theme_summary}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Observed Behavioral Trends</Text>
        {report.behavioral_trends.length === 0 ? (
          <Text style={styles.body}>
            Continue daily check-ins to surface longitudinal trends.
          </Text>
        ) : (
          <View style={styles.listStack}>
            {report.behavioral_trends.map((trend, idx) => (
              <View key={idx} style={styles.bulletRow}>
                <View style={styles.bulletDot} />
                <Text style={styles.bulletText}>{trend}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Gentle Next Steps</Text>
        {report.supportive_recommendations.length === 0 ? (
          <Text style={styles.body}>
            Keep balanced sleep and regular study breaks.
          </Text>
        ) : (
          <View style={styles.listStack}>
            {report.supportive_recommendations.map((rec, idx) => (
              <View key={idx} style={styles.stepRow}>
                <View style={styles.stepBadge}>
                  <Text style={[styles.stepBadgeText, tabularNums]}>
                    {String(idx + 1).padStart(2, '0')}
                  </Text>
                </View>
                <Text style={styles.bulletText}>{rec}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {!isUrgent ? <CrisisHelplineBanner prominent={false} /> : null}

      <View style={styles.disclaimerCard}>
        <Text style={styles.disclaimerTitle}>Wellness Disclaimer</Text>
        <Text style={styles.disclaimerText}>
          {report.disclaimer || WELLBEING_DISCLAIMER}
        </Text>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    skeletonStack: {
      gap: spacing.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    headerCopy: {
      flex: 1,
      gap: 2,
    },
    title: {
      ...typography.title,
      color: colors.text,
    },
    subtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    backSpacing: {
      marginBottom: spacing.sm,
    },
    digestCard: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.lg,
      gap: spacing.sm,
    },
    digestUrgentBorder: {
      borderColor: colors.dangerBorderStrong,
      borderLeftWidth: 4,
      borderLeftColor: colors.danger,
    },
    digestEyebrow: {
      ...typography.caption,
      color: colors.textMuted,
      letterSpacing: 0.3,
    },
    statusPill: {
      alignSelf: 'flex-start',
      borderRadius: radii.pill,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    pillLow: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    pillModerate: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    pillElevated: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    pillUrgent: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorderStrong,
    },
    statusPillText: {
      fontSize: 13,
      fontWeight: '700',
    },
    pillTextLow: {
      color: colors.successText,
    },
    pillTextModerate: {
      color: colors.primaryText,
    },
    pillTextElevated: {
      color: colors.accentText,
    },
    pillTextUrgent: {
      color: colors.dangerText,
    },
    counselorCta: {
      backgroundColor: colors.primarySoft,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      marginBottom: spacing.lg,
      gap: spacing.sm,
    },
    ctaTitle: {
      ...typography.subheading,
      color: colors.primaryText,
    },
    card: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.md,
      gap: spacing.xs,
    },
    cardEyebrow: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.primaryText,
    },
    cardTitle: {
      ...typography.subheading,
      fontSize: 16,
      color: colors.text,
      marginBottom: 2,
    },
    body: {
      ...typography.body,
      fontSize: 14,
      lineHeight: 22,
      color: colors.textSecondary,
    },
    listStack: {
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    bulletRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    bulletDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.primaryText,
      marginTop: 8,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    stepBadge: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.sm,
      paddingHorizontal: 6,
      paddingVertical: 2,
      marginTop: 2,
    },
    stepBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    bulletText: {
      flex: 1,
      ...typography.body,
      fontSize: 14,
      lineHeight: 22,
      color: colors.textSecondary,
    },
    disclaimerCard: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      marginTop: spacing.xs,
      marginBottom: spacing.lg,
      gap: 4,
    },
    disclaimerTitle: {
      ...typography.label,
      fontSize: 12,
      color: colors.text,
    },
    disclaimerText: {
      ...typography.caption,
      lineHeight: 18,
      color: colors.textSecondary,
      fontWeight: '400',
    },
  });
