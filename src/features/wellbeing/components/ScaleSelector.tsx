import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  PressableScale,
  radii,
  spacing,
  tabularNums,
  type ThemeColors,
  typography,
  useThemeStyles,
} from '@shared/ui';

interface ScaleSelectorProps {
  label: string;
  value: number;
  onChange: (score: number) => void;
  lowLabel: string;
  highLabel: string;
  stepLabels?: readonly [string, string, string, string, string];
  tone?: 'primary' | 'warm';
  compactBottom?: boolean;
}

const SCORES = [1, 2, 3, 4, 5] as const;

/**
 * Tactile 5-step visual selector track with live selected descriptor pill.
 */
export function ScaleSelector({
  label,
  value,
  onChange,
  lowLabel,
  highLabel,
  stepLabels,
  tone = 'primary',
  compactBottom = false,
}: ScaleSelectorProps) {
  const styles = useThemeStyles(createStyles);
  const clampedValue = Math.min(5, Math.max(1, value));
  const fillPercent = `${((clampedValue - 1) / 4) * 100}%` as const;
  const activeStepName = stepLabels?.[clampedValue - 1];

  return (
    <View style={compactBottom ? styles.compactContainer : styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>{label}</Text>
        <View
          style={[
            styles.valuePill,
            tone === 'warm' ? styles.valuePillWarm : styles.valuePillPrimary,
          ]}
        >
          <Text
            style={[
              styles.valuePillText,
              tabularNums,
              tone === 'warm'
                ? styles.valuePillTextWarm
                : styles.valuePillTextPrimary,
            ]}
          >
            {activeStepName
              ? `${clampedValue}/5 · ${activeStepName}`
              : `${clampedValue} / 5`}
          </Text>
        </View>
      </View>

      <View
        style={styles.trackShell}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {/* Subtle horizontal progress rail connecting step nodes */}
        <View style={styles.railBackground} pointerEvents="none">
          <View
            style={[
              styles.railFill,
              tone === 'warm' ? styles.railFillWarm : styles.railFillPrimary,
              { width: fillPercent },
            ]}
          />
        </View>

        <View style={styles.nodesRow}>
          {SCORES.map((score) => {
            const selected = clampedValue === score;
            return (
              <PressableScale
                key={score}
                accessibilityRole="radio"
                accessibilityLabel={`${label}, ${score} out of 5${stepLabels?.[score - 1] ? `, ${stepLabels[score - 1]}` : ''}`}
                accessibilityState={{ selected }}
                onPress={() => onChange(score)}
                scaleTo={0.93}
                style={styles.stepNode}
              >
                <View
                  style={[
                    styles.stepBadge,
                    selected &&
                      (tone === 'warm'
                        ? styles.stepNodeSelectedWarm
                        : styles.stepNodeSelectedPrimary),
                  ]}
                >
                  <Text
                    style={[
                      styles.stepNum,
                      tabularNums,
                      selected &&
                        (tone === 'warm'
                          ? styles.stepNumSelectedWarm
                          : styles.stepNumSelectedPrimary),
                    ]}
                  >
                    {score}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
        </View>
      </View>

      <View style={styles.hintRow}>
        <Text style={styles.hintText}>{lowLabel}</Text>
        <Text style={styles.hintText}>{highLabel}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginBottom: spacing.xl,
    },
    compactContainer: {
      marginBottom: 0,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    label: {
      flex: 1,
      ...typography.label,
      fontSize: 14,
      color: colors.text,
    },
    valuePill: {
      borderRadius: radii.pill,
      borderWidth: 1,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    valuePillPrimary: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    valuePillWarm: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    valuePillText: {
      fontSize: 11,
      fontWeight: '600',
    },
    valuePillTextPrimary: {
      color: colors.primaryText,
    },
    valuePillTextWarm: {
      color: colors.accentText,
    },
    trackShell: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      justifyContent: 'center',
      position: 'relative',
    },
    railBackground: {
      position: 'absolute',
      left: 28,
      right: 28,
      height: 3,
      borderRadius: 2,
      backgroundColor: colors.border,
      overflow: 'hidden',
    },
    railFill: {
      height: '100%',
      borderRadius: 2,
    },
    railFillPrimary: {
      backgroundColor: colors.primaryBorder,
    },
    railFillWarm: {
      backgroundColor: colors.accentBorder,
    },
    nodesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    stepNode: {
      flex: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepBadge: {
      width: 40,
      height: 36,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: 'transparent',
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepNodeSelectedPrimary: {
      backgroundColor: colors.surface,
      borderColor: colors.primaryText,
      borderWidth: 1.5,
    },
    stepNodeSelectedWarm: {
      backgroundColor: colors.surface,
      borderColor: colors.accentText,
      borderWidth: 1.5,
    },
    stepNum: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    stepNumSelectedPrimary: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    stepNumSelectedWarm: {
      color: colors.accentText,
      fontWeight: '700',
    },
    hintRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.xs,
    },
    hintText: {
      ...typography.caption,
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: '400',
    },
  });
