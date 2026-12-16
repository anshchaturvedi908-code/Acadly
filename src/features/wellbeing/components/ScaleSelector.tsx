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
 * Tactile 5-step studio meter with progressive tonal fill and live descriptor badge.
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
        <View style={styles.nodesRow}>
          {SCORES.map((score) => {
            const selected = clampedValue === score;
            const filled = score < clampedValue;
            return (
              <PressableScale
                key={score}
                accessibilityRole="radio"
                accessibilityLabel={`${label}, ${score} out of 5${stepLabels?.[score - 1] ? `, ${stepLabels[score - 1]}` : ''}`}
                accessibilityState={{ selected }}
                onPress={() => onChange(score)}
                scaleTo={0.94}
                style={styles.stepNode}
              >
                <View
                  style={[
                    styles.stepBadge,
                    filled &&
                      (tone === 'warm'
                        ? styles.stepNodeFilledWarm
                        : styles.stepNodeFilledPrimary),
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
                      filled &&
                        (tone === 'warm'
                          ? styles.stepNumFilledWarm
                          : styles.stepNumFilledPrimary),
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
      alignItems: 'center',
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
      paddingVertical: 3,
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
      fontWeight: '700',
    },
    valuePillTextPrimary: {
      color: colors.primaryText,
    },
    valuePillTextWarm: {
      color: colors.accentText,
    },
    trackShell: {
      backgroundColor: colors.background,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 4,
    },
    nodesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    stepNode: {
      flex: 1,
      minHeight: 42,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepBadge: {
      width: '100%',
      height: 38,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: 'transparent',
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepNodeFilledPrimary: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    stepNodeFilledWarm: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accentBorder,
    },
    stepNodeSelectedPrimary: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    stepNodeSelectedWarm: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    stepNum: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    stepNumFilledPrimary: {
      color: colors.primaryText,
    },
    stepNumFilledWarm: {
      color: colors.accentText,
    },
    stepNumSelectedPrimary: {
      color: colors.onPrimary,
      fontWeight: '700',
    },
    stepNumSelectedWarm: {
      color: colors.onPrimary,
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