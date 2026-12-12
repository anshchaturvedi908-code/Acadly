import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { STUDY_NICHES, type StudyNiche } from '@shared/security';

import { colors, radii, spacing } from './theme';

interface NicheSelectorProps {
  value: StudyNiche | null;
  onChange: (niche: StudyNiche) => void;
  error?: string | null;
}

export function NicheSelector({ value, onChange, error }: NicheSelectorProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>Study Niche</Text>
      <View style={styles.grid}>
        {STUDY_NICHES.map((niche) => {
          const selected = value === niche;
          return (
            <Pressable
              key={niche}
              accessibilityRole="radio"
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

const styles = StyleSheet.create({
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
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  chipTextSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  errorText: {
    marginTop: spacing.xs,
    fontSize: 12,
    color: colors.danger,
  },
});
