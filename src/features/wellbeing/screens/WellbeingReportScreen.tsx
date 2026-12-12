import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@features/auth';
import { Button, colors, radii, Screen, spacing } from '@shared/ui';

import { CrisisHelplineBanner } from '../components/CrisisHelplineBanner';
import { useWellbeingReports } from '../hooks/useWellbeing';
import type { WellbeingStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<WellbeingStackParamList, 'WellbeingReport'>;

const LEVEL_LABELS: Record<string, string> = {
  low: 'Low Distress Indicators',
  moderate: 'Moderate Stress Indicators',
  elevated: 'Elevated Stress Indicators',
  high_distress: 'High Distress Indicators — Support Recommended',
};

export function WellbeingReportScreen({ route, navigation }: Props) {
  const { reportId } = route.params;
  const { userId } = useAuth();
  const { data: reports = [] } = useWellbeingReports(userId);

  const report = reports.find((r) => r.id === reportId) ?? reports[0];

  if (!report) {
    return (
      <Screen>
        <Text style={styles.title}>Wellbeing &amp; Stress Screening</Text>
        <Text style={styles.body}>Report not found.</Text>
        <Button label="Back" onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  const isUrgent =
    report.crisis_flagged || report.screening_level === 'high_distress';

  return (
    <Screen>
      <Text style={styles.title}>Wellbeing &amp; Stress Screening</Text>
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

      <View style={styles.disclaimerCard}>
        <Text style={styles.disclaimerTitle}>Medical Disclaimer</Text>
        <Text style={styles.disclaimerText}>{report.disclaimer}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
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
  levelCard: {
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    marginBottom: spacing.lg,
  },
  levelCardStandard: {
    backgroundColor: colors.primarySoft,
    borderColor: '#BFDBFE',
  },
  levelCardUrgent: {
    backgroundColor: colors.dangerSoft,
    borderColor: '#FCA5A5',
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
    color: colors.primary,
  },
  urgentText: {
    color: colors.danger,
  },
  counselorCta: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    marginBottom: spacing.lg,
  },
  ctaTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary,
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
