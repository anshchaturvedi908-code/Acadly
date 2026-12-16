import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  hairline,
  radii,
  spacing,
  tabularNums,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import type { DecryptedWellbeingLog } from '../types';

interface WellbeingTrendChartProps {
  logs: DecryptedWellbeingLog[];
  daysLogged?: number;
}

const CHART_HEIGHT = 112;
const REQUIRED_DAYS_FOR_SCREENING = 7;

function clampMetric(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return 1;
  }
  return Math.min(5, Math.max(1, num));
}

/**
 * Clean 14-day Mood vs Stress bar analytics card with summary telemetry,
 * reference gridlines, and 7-day screening unlock progress.
 */
export const WellbeingTrendChart = React.memo(function WellbeingTrendChart({
  logs,
  daysLogged,
}: WellbeingTrendChartProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);

  const ordered = [...logs]
    .filter(
      (entry) =>
        typeof entry?.logDate === 'string' && entry.logDate.length >= 10,
    )
    .sort((a, b) => a.logDate.localeCompare(b.logDate))
    .slice(-14);

  const effectiveDays = Math.max(ordered.length, daysLogged ?? ordered.length);
  const progressPct = Math.min(
    100,
    Math.round((effectiveDays / REQUIRED_DAYS_FOR_SCREENING) * 100),
  );
  const unlockWidth = `${progressPct}%` as const;

  const avgMood =
    ordered.length > 0
      ? (
          ordered.reduce((acc, item) => acc + clampMetric(item.moodScore), 0) /
          ordered.length
        ).toFixed(1)
      : null;
  const avgStress =
    ordered.length > 0
      ? (
          ordered.reduce(
            (acc, item) => acc + clampMetric(item.stressLevel),
            0,
          ) / ordered.length
        ).toFixed(1)
      : null;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>Mood vs Stress</Text>
          <Text style={styles.averagesText}>
            Rolling 14-day balance overview
          </Text>
        </View>

        <View style={styles.legendRow}>
          <View style={[styles.legendPill, styles.moodPill]}>
            <View
              style={[styles.dot, { backgroundColor: colors.primaryText }]}
            />
            <Text style={styles.moodPillText}>Mood</Text>
          </View>
          <View style={[styles.legendPill, styles.stressPill]}>
            <View style={[styles.dot, { backgroundColor: colors.accent }]} />
            <Text style={styles.stressPillText}>Stress</Text>
          </View>
        </View>
      </View>

      {avgMood && avgStress ? (
        <View style={styles.summaryStrip}>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Avg Mood</Text>
            <Text style={[styles.summaryValuePrimary, tabularNums]}>
              {avgMood}/5
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Avg Stress</Text>
            <Text style={[styles.summaryValueWarm, tabularNums]}>
              {avgStress}/5
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Window</Text>
            <Text style={[styles.summaryValue, tabularNums]}>
              {ordered.length}d
            </Text>
          </View>
        </View>
      ) : null}

      {ordered.length === 0 ? (
        <View style={styles.emptyChartBox}>
          <View style={styles.emptyGuideLine} />
          <Text style={styles.emptyTitle}>No check-ins plotted yet</Text>
          <Text style={styles.emptySubtitle}>
            Save your first daily reflection above to start plotting mood and
            stress trends.
          </Text>
        </View>
      ) : (
        <View style={styles.plotShell}>
          {/* Y-axis scale ticks */}
          <View style={styles.yAxis}>
            <Text style={[styles.axisTick, tabularNums]}>5</Text>
            <Text style={[styles.axisTick, tabularNums]}>3</Text>
            <Text style={[styles.axisTick, tabularNums]}>1</Text>
          </View>

          <View style={styles.barsStage}>
            {/* Reference baseline & mid gridlines behind bars */}
            <View style={styles.gridOverlay} pointerEvents="none">
              <View style={styles.gridLine} />
              <View style={styles.gridLine} />
              <View style={styles.baselineLine} />
            </View>

            <View style={styles.chartRow}>
              {ordered.map((entry, idx) => {
                const mood = clampMetric(entry.moodScore);
                const stress = clampMetric(entry.stressLevel);
                const moodHeight = Math.max(
                  10,
                  Math.round((mood / 5) * CHART_HEIGHT),
                );
                const stressHeight = Math.max(
                  10,
                  Math.round((stress / 5) * CHART_HEIGHT),
                );
                const isLatest = idx === ordered.length - 1;
                const showDate =
                  ordered.length <= 7 ||
                  idx === 0 ||
                  isLatest ||
                  idx % 2 === 0;

                return (
                  <View
                    key={entry.id}
                    accessible
                    accessibilityLabel={`${entry.logDate}: Mood ${mood} of 5, Stress ${stress} of 5`}
                    style={styles.barGroup}
                  >
                    <View style={styles.barsPair}>
                      <View
                        style={[styles.moodBar, { height: moodHeight }]}
                      />
                      <View
                        style={[styles.stressBar, { height: stressHeight }]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.dayLabel,
                        tabularNums,
                        isLatest && styles.dayLabelLatest,
                      ]}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                    >
                      {showDate ? entry.logDate.slice(5) : ''}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {effectiveDays < REQUIRED_DAYS_FOR_SCREENING ? (
        <View style={styles.unlockBox}>
          <View style={styles.unlockRow}>
            <Text style={[styles.unlockText, tabularNums]}>
              {effectiveDays} of {REQUIRED_DAYS_FOR_SCREENING} days to unlock
              screening
            </Text>
            <Text style={[styles.unlockPct, tabularNums]}>{progressPct}%</Text>
          </View>
          <View style={styles.unlockTrack}>
            <View style={[styles.unlockFill, { width: unlockWidth }]} />
          </View>
        </View>
      ) : null}
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.lg,
      gap: spacing.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
      flexWrap: 'wrap',
    },
    titleBlock: {
      gap: 2,
      flexShrink: 1,
    },
    title: {
      ...typography.subheading,
      fontSize: 16,
      color: colors.text,
    },
    averagesText: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    legendPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderRadius: radii.pill,
      borderWidth: 1,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    moodPill: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    stressPill: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    moodPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    stressPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accentText,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    summaryStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      paddingVertical: spacing.sm,
    },
    summaryCell: {
      flex: 1,
      alignItems: 'center',
      gap: 2,
    },
    summaryDivider: {
      width: 1,
      height: 24,
      backgroundColor: colors.border,
    },
    summaryLabel: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textMuted,
    },
    summaryValue: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    summaryValuePrimary: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.primaryText,
    },
    summaryValueWarm: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.accentText,
    },
    plotShell: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: spacing.sm,
      paddingTop: spacing.xs,
    },
    yAxis: {
      height: CHART_HEIGHT,
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      paddingBottom: 2,
    },
    axisTick: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textMuted,
    },
    barsStage: {
      flex: 1,
      position: 'relative',
    },
    gridOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: CHART_HEIGHT,
      justifyContent: 'space-between',
    },
    gridLine: {
      height: 1,
      backgroundColor: colors.border,
      opacity: 0.65,
    },
    baselineLine: {
      height: 1,
      backgroundColor: colors.border,
    },
    chartRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: 4,
    },
    barGroup: {
      flex: 1,
      alignItems: 'center',
    },
    barsPair: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 2.5,
      height: CHART_HEIGHT,
    },
    moodBar: {
      width: 7,
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
      backgroundColor: colors.primaryText,
    },
    stressBar: {
      width: 7,
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
      backgroundColor: colors.accent,
    },
    dayLabel: {
      marginTop: 6,
      fontSize: 10,
      minHeight: 14,
      color: colors.textMuted,
      fontWeight: '500',
    },
    dayLabelLatest: {
      color: colors.text,
      fontWeight: '700',
    },
    emptyChartBox: {
      backgroundColor: colors.background,
      borderRadius: radii.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.border,
      padding: spacing.lg,
      alignItems: 'center',
      gap: spacing.xs,
    },
    emptyGuideLine: {
      width: 32,
      height: 2,
      borderRadius: 1,
      backgroundColor: colors.border,
      marginBottom: 4,
    },
    emptyTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    emptySubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      textAlign: 'center',
      fontWeight: '400',
    },
    unlockBox: {
      backgroundColor: colors.background,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm,
    },
    unlockRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    unlockText: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    unlockPct: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primaryText,
    },
    unlockTrack: {
      height: 6,
      borderRadius: radii.pill,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    unlockFill: {
      height: '100%',
      borderRadius: radii.pill,
      backgroundColor: colors.primaryText,
    },
  });