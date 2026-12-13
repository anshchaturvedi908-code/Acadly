import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  radii,
  spacing,
  type ThemeColors,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import type { DecryptedWellbeingLog } from '../types';

interface WellbeingTrendChartProps {
  logs: DecryptedWellbeingLog[];
}

function clampMetric(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return 1;
  }
  return Math.min(5, Math.max(1, num));
}

export const WellbeingTrendChart = React.memo(function WellbeingTrendChart({
  logs,
}: WellbeingTrendChartProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);

  const ordered = [...logs]
    .filter((entry) => typeof entry?.logDate === 'string' && entry.logDate.length >= 10)
    .sort((a, b) => a.logDate.localeCompare(b.logDate))
    .slice(-14);

  if (ordered.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>14-Day Mood vs Stress Trend</Text>
      <View style={styles.chartRow}>
        {ordered.map((entry, idx) => {
          const mood = clampMetric(entry.moodScore);
          const stress = clampMetric(entry.stressLevel);
          const moodHeight = Math.max(8, Math.round((mood / 5) * 64));
          const stressHeight = Math.max(8, Math.round((stress / 5) * 64));
          const compactLabel =
            ordered.length > 7 && idx % 2 === 1 && idx !== ordered.length - 1
              ? ''
              : entry.logDate.slice(5);

          return (
            <View
              key={entry.id}
              accessible
              accessibilityLabel={`${entry.logDate}: Mood ${mood} of 5, Stress ${stress} of 5`}
              style={styles.barGroup}
            >
              <View style={styles.barsPair}>
                <View style={[styles.moodBar, { height: moodHeight }]} />
                <View style={[styles.stressBar, { height: stressHeight }]} />
              </View>
              <Text style={styles.dayLabel} numberOfLines={1}>
                {compactLabel}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.primaryText }]} />
          <Text style={styles.legendText}>Mood (1–5)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.dangerText }]} />
          <Text style={styles.legendText}>Stress (1–5)</Text>
        </View>
      </View>
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.md,
    },
    chartRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      minHeight: 88,
      gap: 2,
    },
    barGroup: {
      flex: 1,
      alignItems: 'center',
    },
    barsPair: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 2,
      height: 68,
    },
    moodBar: {
      width: 6,
      borderRadius: 3,
      backgroundColor: colors.primaryText,
    },
    stressBar: {
      width: 6,
      borderRadius: 3,
      backgroundColor: colors.dangerText,
    },
    dayLabel: {
      marginTop: 4,
      fontSize: 9,
      minHeight: 12,
      color: colors.textMuted,
    },
    legend: {
      flexDirection: 'row',
      gap: spacing.lg,
      marginTop: spacing.md,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    legendText: {
      fontSize: 12,
      color: colors.textSecondary,
    },
  });
