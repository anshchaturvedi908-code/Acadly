import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing } from '@shared/ui';

import type { DecryptedWellbeingLog } from '../types';

interface WellbeingTrendChartProps {
  logs: DecryptedWellbeingLog[];
}

export const WellbeingTrendChart = React.memo(function WellbeingTrendChart({
  logs,
}: WellbeingTrendChartProps) {
  const ordered = [...logs].slice(0, 14).reverse();

  if (ordered.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>14-Day Mood vs Stress Trend</Text>
      <View style={styles.chartRow}>
        {ordered.map((entry) => {
          const moodHeight = Math.max(8, (entry.moodScore / 5) * 64);
          const stressHeight = Math.max(8, (entry.stressLevel / 5) * 64);
          return (
            <View key={entry.id} style={styles.barGroup}>
              <View style={styles.barsPair}>
                <View style={[styles.moodBar, { height: moodHeight }]} />
                <View style={[styles.stressBar, { height: stressHeight }]} />
              </View>
              <Text style={styles.dayLabel}>
                {entry.logDate.slice(5)}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.primary }]} />
          <Text style={styles.legendText}>Mood (1–5)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.danger }]} />
          <Text style={styles.legendText}>Stress (1–5)</Text>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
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
    height: 86,
    gap: 4,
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
    backgroundColor: colors.primary,
  },
  stressBar: {
    width: 6,
    borderRadius: 3,
    backgroundColor: colors.danger,
  },
  dayLabel: {
    marginTop: 4,
    fontSize: 9,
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
