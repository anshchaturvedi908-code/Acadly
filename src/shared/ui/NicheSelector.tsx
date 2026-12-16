import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { STUDY_NICHES, type StudyNiche } from '@shared/security';

import { PressableScale } from './PressableScale';
import { radii, spacing, type ThemeColors, typography } from './theme';
import { useThemeStyles } from './ThemeContext';

const NICHE_SUBTITLES: Record<StudyNiche, string> = {
  Engineering: 'STEM & Systems',
  Medical: 'Clinical & Bio',
  UPSC: 'Civil Services',
  Coding: 'Software & CS',
  Finance: 'Markets & Econ',
  Law: 'Legal & Policy',
  Other: 'Custom Track',
};

interface NicheSelectorProps {
  value: StudyNiche | null;
  onChange: (niche: StudyNiche) => void;
  error?: string | null;
  variant?: 'chips' | 'grid';
  hideLabel?: boolean;
}

/**
 * Tactile study-niche selector supporting compact pill chips or a 2-column card grid.
 */
export function NicheSelector({
  value,
  onChange,
  error,
  variant = 'chips',
  hideLabel = false,
}: NicheSelectorProps) {
  const styles = useThemeStyles(createStyles);
  const isGrid = variant === 'grid';

  return (
    <View style={hideLabel ? styles.compactContainer : styles.container}>
      {!hideLabel ? <Text style={styles.label}>Study Niche</Text> : null}

      <View
        style={isGrid ? styles.cardGrid : styles.chipRow}
        accessibilityRole="radiogroup"
        accessibilityLabel="Study Niche"
      >
        {STUDY_NICHES.map((niche) => {
          const selected = value === niche;

          if (isGrid) {
            return (
              <PressableScale
                key={niche}
                accessibilityRole="radio"
                accessibilityLabel={`${niche}, ${NICHE_SUBTITLES[niche]}`}
                accessibilityState={{ selected }}
                onPress={() => onChange(niche)}
                scaleTo={0.97}
                style={[styles.cardItem, selected && styles.cardItemSelected]}
              >
                <View style={styles.cardTopRow}>
                  <Text
                    style={[
                      styles.cardTitle,
                      selected && styles.cardTitleSelected,
                    ]}
                  >
                    {niche}
                  </Text>
                  <View
                    style={[
                      styles.radioOuter,
                      selected && styles.radioOuterSelected,
                    ]}
                  >
                    {selected ? <View style={styles.radioInner} /> : null}
                  </View>
                </View>
                <Text
                  style={[
                    styles.cardSubtitle,
                    selected && styles.cardSubtitleSelected,
                  ]}
                  numberOfLines={1}
                >
                  {NICHE_SUBTITLES[niche]}
                </Text>
              </PressableScale>
            );
          }

          return (
            <PressableScale
              key={niche}
              accessibilityRole="radio"
              accessibilityLabel={niche}
              accessibilityState={{ selected }}
              onPress={() => onChange(niche)}
              scaleTo={0.97}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text
                style={[styles.chipText, selected && styles.chipTextSelected]}
              >
                {niche}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {error ? (
        <View style={styles.errorRow} accessibilityRole="alert">
          <View style={styles.errorDot} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginBottom: spacing.lg,
    },
    compactContainer: {
      marginBottom: 0,
    },
    label: {
      ...typography.label,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radii.pill,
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
    cardGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    cardItem: {
      flexGrow: 1,
      flexBasis: '46%',
      minHeight: 68,
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cardItemSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryText,
      borderWidth: 1.5,
    },
    cardTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    cardTitle: {
      ...typography.subheading,
      color: colors.text,
    },
    cardTitleSelected: {
      color: colors.primaryText,
    },
    cardSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: spacing.xs,
      fontWeight: '400',
    },
    cardSubtitleSelected: {
      color: colors.primaryText,
      fontWeight: '500',
    },
    radioOuter: {
      width: 16,
      height: 16,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOuterSelected: {
      borderColor: colors.primaryText,
    },
    radioInner: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.primaryText,
    },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
    errorDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.dangerText,
    },
    errorText: {
      ...typography.caption,
      color: colors.dangerText,
    },
  });
