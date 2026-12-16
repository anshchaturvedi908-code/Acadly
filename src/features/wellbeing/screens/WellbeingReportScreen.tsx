import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@features/auth';
import { isUuid } from '@shared/security';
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
  {
    pill: string;
    summary: string;
    tone: 'low' | 'moderate' | 'elevated' | 'urgent';
  }
> = {
  low: {
    pill: 'Low Distress',
    summary:
      'Your recent check-ins show steady balance across sleep, mood, and workload.',
    tone: 'low',
  },
  moderate: {
    pill: 'Moderate Stress',
    summary:
      'Noticeable study strain appeared on several days; gentle pacing helps prevent buildup.',
    tone: 'moderate',
  },
  elevated: {
    pill: 'Elevated Stress',
    summary:
      'Sustained stress or fatigue themes suggest lightening your schedule and seeking support.',
    tone: 'elevated',
  },
  high_distress: {
    pill: 'High Distress · Support Recommended',
    summary:
      'Significant distress themes were flagged. Reaching out to a counselor or helpline is strongly encouraged.',
    tone: 'urgent',
  },
};

function formatCompactWindow(start: string, end: string): string {
  const s = start.length >= 10 ? start.slice(5) : start;
  const e = end.length >= 10 ? end.slice(5) : end;
  return `${s} → ${e}`;
}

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
          <SkeletonBox width="100%" height={172} borderRadius={22} />
          <View style={styles.card}>
            <SkeletonBox width={110} height={18} borderRadius={radii.pill} />
            <SkeletonBox width="100%" height={18} borderRadius={radii.sm} />
            <SkeletonBox width="84%" height={14} borderRadius={radii.sm} />
          </View>
          <View style={styles.card}>
            <SkeletonBox width="48%" height={16} borderRadius={radii.sm} />
            <SkeletonBox width="100%" height={52} borderRadius={radii.sm} />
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
        <Button
          label="Back to Wellbeing"
          variant="secondary"
          onPress={goBackSafe}
        />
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
      {/* Obsidian Wellness Digest Hero Card */}
      <View
        style={[
          styles.heroCard,
          levelInfo.tone === 'urgent' && styles.heroCardUrgent,
        ]}
      >
        <View style={styles.heroTopRow}>
          <View
            style={[
              styles.heroStatusPill,
              levelInfo.tone === 'urgent'
                ? styles.heroPillUrgent
                : levelInfo.tone === 'elevated'
                  ? styles.heroPillWarm
                  : styles.heroPillCalm,
            ]}
          >
            <View
              style={[
                styles.heroDot,
                levelInfo.tone === 'urgent'
                  ? styles.heroDotUrgent
                  : levelInfo.tone === 'elevated'
                    ? styles.heroDotWarm
                    : styles.heroDotCalm,
              ]}
            />
            <Text
              style={[
                styles.heroStatusText,
                levelInfo.tone === 'urgent'
                  ? styles.heroStatusTextUrgent
                  : levelInfo.tone === 'elevated'
                    ? styles.heroStatusTextWarm
                    : styles.heroStatusTextCalm,
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {levelInfo.pill}
            </Text>
          </View>

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={goBackSafe}
            scaleTo={0.95}
            style={styles.heroBackPill}
          >
            <Text style={styles.heroBackText}>Back</Text>
          </PressableScale>
        </View>

        <View style={styles.heroCopy}>
          <Text style={styles.heroEyebrow}>NON-DIAGNOSTIC SCREENING</Text>
          <Text style={styles.heroTitle} accessibilityRole="header">
            Wellness Digest
          </Text>
          <Text style={styles.heroSubtitle}>{levelInfo.summary}</Text>
        </View>

        <View style={styles.heroBentoRow}>
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Analyzed</Text>
            <Text style={[styles.heroBentoAccent, tabularNums]}>
              {report.days_analyzed}d
            </Text>
          </View>
          <View style={styles.heroBentoDivider} />
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Window</Text>
            <Text
              style={[styles.heroBentoValue, tabularNums]}
              numberOfLines={1}
            >
              {formatCompactWindow(
                report.window_start_date,
                report.window_end_date,
              )}
            </Text>
          </View>
          <View style={styles.heroBentoDivider} />
          <View style={styles.heroBentoItem}>
            <Text style={styles.heroBentoLabel}>Care</Text>
            <Text
              style={[
                styles.heroBentoValue,
                report.recommend_professional_support && styles.heroBentoWarm,
              ]}
            >
              {report.recommend_professional_support
                ? 'Suggested'
                : 'Self-Care'}
            </Text>
          </View>
        </View>
      </View>

      {isUrgent ? <CrisisHelplineBanner prominent /> : null}

      {report.recommend_professional_support ? (
        <View style={styles.counselorCta}>
          <Text style={styles.ctaTitle}>Connect with a Counselor</Text>
          <Text style={styles.ctaBody}>
            Speaking with a qualified counselor can offer structured tools and a
            safe space alongside your studies.
          </Text>
          <Button
            label="Find a Verified Counselor"
            onPress={() => navigation.navigate('CounselorDirectory')}
          />
        </View>
      ) : null}

      <Text style={styles.sectionEyebrow}>SCREENING THEMES</Text>

      <View style={[styles.card, styles.cardAccentPrimary]}>
        <View style={styles.themeBadgePrimary}>
          <Text style={styles.themeBadgeTextPrimary}>PHQ-9 CONTEXT</Text>
        </View>
        <Text style={styles.cardTitle}>Mood &amp; Energy Themes</Text>
        <Text style={styles.body}>{report.phq9_theme_summary}</Text>
      </View>

      <View style={[styles.card, styles.cardAccentWarm]}>
        <View style={styles.themeBadgeWarm}>
          <Text style={styles.themeBadgeTextWarm}>GAD-7 CONTEXT</Text>
        </View>
        <Text style={styles.cardTitle}>Stress &amp; Worry Themes</Text>
        <Text style={styles.body}>{report.gad7_theme_summary}</Text>
      </View>

      <Text style={styles.sectionEyebrow}>PATTERNS &amp; NEXT STEPS</Text>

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
    title: {
      ...typography.title,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    backSpacing: {
      marginBottom: spacing.sm,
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
    heroCardUrgent: {
      borderColor: colors.videoTileVoteBorder,
      borderLeftWidth: 4,
      borderLeftColor: colors.danger,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    heroStatusPill: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: radii.pill,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    heroPillCalm: {
      backgroundColor: colors.videoTileSageBg,
      borderColor: colors.videoTileSageBorder,
    },
    heroPillWarm: {
      backgroundColor: colors.videoTileWarmBg,
      borderColor: colors.videoTileWarmBorder,
    },
    heroPillUrgent: {
      backgroundColor: colors.videoTileVoteBg,
      borderColor: colors.videoTileVoteBorder,
    },
    heroDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    heroDotCalm: {
      backgroundColor: colors.timerCardAccent,
    },
    heroDotWarm: {
      backgroundColor: colors.videoTileAccentWarm,
    },
    heroDotUrgent: {
      backgroundColor: colors.onDanger,
    },
    heroStatusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    heroStatusTextCalm: {
      color: colors.timerCardAccent,
    },
    heroStatusTextWarm: {
      color: colors.videoTileAccentWarm,
    },
    heroStatusTextUrgent: {
      color: colors.onDanger,
    },
    heroBackPill: {
      minHeight: 34,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroBackText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    heroCopy: {
      gap: 4,
    },
    heroEyebrow: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 1,
      color: colors.timerCardLabel,
    },
    heroTitle: {
      ...typography.title,
      fontSize: 23,
      color: colors.timerCardText,
    },
    heroSubtitle: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.timerCardLabel,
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
      paddingHorizontal: 2,
    },
    heroBentoDivider: {
      width: 1,
      height: 26,
      backgroundColor: colors.timerCardBorder,
    },
    heroBentoLabel: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.timerCardLabel,
    },
    heroBentoValue: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    heroBentoAccent: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroBentoWarm: {
      color: colors.videoTileAccentWarm,
    },
    sectionEyebrow: {
      fontSize: 11,
      lineHeight: 15,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.textSecondary,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    counselorCta: {
      backgroundColor: colors.primarySoft,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderLeftWidth: 3.5,
      borderColor: colors.primaryBorder,
      borderLeftColor: colors.primary,
      marginBottom: spacing.lg,
      gap: spacing.sm,
    },
    ctaTitle: {
      ...typography.subheading,
      color: colors.primaryText,
    },
    ctaBody: {
      ...typography.body,
      color: colors.text,
    },
    card: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.md,
      gap: spacing.xs,
    },
    cardAccentPrimary: {
      borderLeftWidth: 3.5,
      borderLeftColor: colors.primary,
    },
    cardAccentWarm: {
      borderLeftWidth: 3.5,
      borderLeftColor: colors.accent,
    },
    themeBadgePrimary: {
      alignSelf: 'flex-start',
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      marginBottom: 2,
    },
    themeBadgeTextPrimary: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.6,
      color: colors.primaryText,
    },
    themeBadgeWarm: {
      alignSelf: 'flex-start',
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      marginBottom: 2,
    },
    themeBadgeTextWarm: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.6,
      color: colors.accentText,
    },
    cardTitle: {
      ...typography.subheading,
      fontSize: 16,
      color: colors.text,
      marginBottom: 2,
    },
    body: {
      ...typography.body,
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
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.sm,
      paddingHorizontal: 6,
      paddingVertical: 2,
      marginTop: 2,
    },
    stepBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    bulletText: {
      flex: 1,
      ...typography.body,
      lineHeight: 21,
      color: colors.textSecondary,
    },
    disclaimerCard: {
      ...hairline.mutedCard(colors),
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