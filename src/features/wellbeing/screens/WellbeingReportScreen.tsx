import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@features/auth';
import { isUuid } from '@shared/security';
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

import { CrisisHelplineBanner } from '../components/CrisisHelplineBanner';
import {
  useWellbeingReportById,
  useWellbeingReports,
} from '../hooks/useWellbeing';
import type { WellbeingStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<WellbeingStackParamList, 'WellbeingReport'>;

const LEVEL_LABELS: Record<string, string> = {
  low: 'Low Distress Indicators',
  moderate: 'Moderate Stress Indicators',
  elevated: 'Elevated Stress Indicators',
  high_distress: 'High Distress Indicators — Support Recommended',
};

export function WellbeingReportScreen({ route, navigation }: Props) {
  const { colors } = useTheme();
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
          Wellbeing &amp; Stress Screening
        </Text>
        <StatusBanner message="Invalid screening report link." tone="error" />
        <Button label="Back to Wellbeing" onPress={goBackSafe} />
      </Screen>
    );
  }

  if (!report && (isListLoading || isSingleLoading)) {
    return (
      <Screen scrollable={false} style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primaryText} />
        <Text style={styles.body}>Loading screening report…</Text>
      </Screen>
    );
  }

  if (!report && (isListError || isSingleError)) {
    return (
      <Screen>
        <Text style={styles.title} accessibilityRole="header">
          Wellbeing &amp; Stress Screening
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
          Wellbeing &amp; Stress Screening
        </Text>
        <Text style={styles.body}>Report not found.</Text>
        <Button label="Back to Wellbeing" onPress={goBackSafe} />
      </Screen>
    );
  }

  const isUrgent =
    report.crisis_flagged || report.screening_level === 'high_distress';

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Text style={styles.title} accessibilityRole="header">
          Wellbeing &amp; Stress Screening
        </Text>
        <Button label="Back" variant="ghost" onPress={goBackSafe} />
      </View>
      <Text style={styles.subtitle}>
        Window: {report.window_start_date} to {report.window_end_date} (
        {report.days_analyzed} days analyzed)
      </Text>

      {isUrgent ? <CrisisHelplineBanner prominent /> : null}

      <View
        style={[
          styles.levelCard,
          isUrgent ? styles.levelCardUrgent : styles.levelCardStandard,
        ]}
      >
        <Text style={styles.levelHeading}>Non-Diagnostic Screening Result</Text>
        <Text style={[styles.levelValue, isUrgent && styles.urgentText]}>
          {LEVEL_LABELS[report.screening_level] ?? report.screening_level}
        </Text>
      </View>

      {report.recommend_professional_support ? (
        <View style={styles.counselorCta}>
          <Text style={styles.ctaTitle}>Connect with a Counselor</Text>
          <Text style={styles.body}>
            Because your screening reflects elevated or persistent distress
            themes, speaking with a qualified counselor can help.
          </Text>
          <Button
            label="Find a Verified Counselor"
            onPress={() => navigation.navigate('CounselorDirectory')}
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Mood &amp; Energy Themes (PHQ-9 Context)</Text>
        <Text style={styles.body}>{report.phq9_theme_summary}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          Stress &amp; Worry Themes (GAD-7 Context)
        </Text>
        <Text style={styles.body}>{report.gad7_theme_summary}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Observed Behavioral Trends</Text>
        {report.behavioral_trends.map((trend, idx) => (
          <Text key={idx} style={styles.bullet}>
            • {trend}
          </Text>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Supportive Next Steps</Text>
        {report.supportive_recommendations.map((rec, idx) => (
          <Text key={idx} style={styles.bullet}>
            • {rec}
          </Text>
        ))}
      </View>

      {!isUrgent ? <CrisisHelplineBanner prominent={false} /> : null}

      <View style={styles.disclaimerCard}>
        <Text style={styles.disclaimerTitle}>Medical Disclaimer</Text>
        <Text style={styles.disclaimerText}>{report.disclaimer}</Text>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    title: {
      flex: 1,
      fontSize: 25,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    backSpacing: {
      marginBottom: spacing.sm,
    },
    levelCard: {
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      marginBottom: spacing.lg,
    },
    levelCardStandard: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    levelCardUrgent: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorderStrong,
    },
    levelHeading: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      marginBottom: 4,
    },
    levelValue: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.primaryText,
    },
    urgentText: {
      color: colors.dangerText,
    },
    counselorCta: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.primaryText,
      marginBottom: spacing.lg,
    },
    ctaTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.primaryText,
      marginBottom: spacing.xs,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.md,
    },
    cardTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    body: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
    },
    bullet: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
      marginBottom: 4,
    },
    disclaimerCard: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radii.md,
      padding: spacing.md,
      marginTop: spacing.xs,
    },
    disclaimerTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    disclaimerText: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.textSecondary,
    },
  });
