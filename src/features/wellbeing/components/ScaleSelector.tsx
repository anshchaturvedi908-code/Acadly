import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii, spacing, type ThemeColors, useThemeStyles } from '@shared/ui';

interface ScaleSelectorProps {
  label: string;
  value: number;
  onChange: (score: number) => void;
  lowLabel: string;
  highLabel: string;
}

const SCORES = [1, 2, 3, 4, 5] as const;

export function ScaleSelector({
  label,
  value,
  onChange,
  lowLabel,
  highLabel,
}: ScaleSelectorProps) {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={styles.row}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {SCORES.map((score) => {
          const selected = value === score;
          return (
            <Pressable
              key={score}
              accessibilityRole="radio"
              accessibilityLabel={`${label}, ${score} out of 5`}
              accessibilityState={{ selected }}
              onPress={() => onChange(score)}
              style={[styles.pill, selected && styles.pillSelected]}
            >
              <Text
                style={[styles.pillText, selected && styles.pillTextSelected]}
              >
                {score}
              </Text>
            </Pressable>
          );
        })}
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
      marginBottom: spacing.lg,
    },
    label: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    pill: {
      flex: 1,
      minHeight: 44,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
    },
    pillText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    pillTextSelected: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    hintRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.xs,
    },
    hintText: {
      fontSize: 11,
      color: colors.textMuted,
    },
  });
