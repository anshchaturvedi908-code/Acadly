import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { STUDY_NICHES, type StudyNiche } from '@shared/security';

import { radii, spacing, type ThemeColors } from './theme';
import { useThemeStyles } from './ThemeContext';

interface NicheSelectorProps {
  value: StudyNiche | null;
  onChange: (niche: StudyNiche) => void;
  error?: string | null;
}

export function NicheSelector({ value, onChange, error }: NicheSelectorProps) {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Study Niche</Text>
      <View
        style={styles.grid}
        accessibilityRole="radiogroup"
        accessibilityLabel="Study Niche"
      >
        {STUDY_NICHES.map((niche) => {
          const selected = value === niche;
          return (
            <Pressable
              key={niche}
              accessibilityRole="radio"
              accessibilityLabel={niche}
              accessibilityState={{ selected }}
              onPress={() => onChange(niche)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {niche}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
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
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
    },
    chipText: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    chipTextSelected: {
      color: colors.primaryText,
      fontWeight: '600',
    },
    errorText: {
      marginTop: spacing.xs,
      fontSize: 12,
      color: colors.dangerText,
    },
  });
