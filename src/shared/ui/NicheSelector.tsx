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

const NICHE_CODES: Record<StudyNiche, string> = {
  Engineering: 'ENG',
  Medical: 'MED',
  UPSC: 'IAS',
  Coding: 'DEV',
  Finance: 'FIN',
  Law: 'LAW',
  Other: 'GEN',
};

interface NicheSelectorProps {
  value: StudyNiche | null;
  onChange: (niche: StudyNiche) => void;
  error?: string | null;
  variant?: 'chips' | 'grid';
  hideLabel?: boolean;
}

/**
 * Tactile study-track selector supporting crisp filter pills or a 2-column Bento grid.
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
      {!hideLabel ? (
        <View style={styles.labelRow}>
          <Text style={styles.label}>Study Track</Text>
          {value ? (
            <View style={styles.selectedPill}>
              <View style={styles.selectedDot} />
              <Text style={styles.selectedPillText}>{value}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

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
                  <View
                    style={[
                      styles.codeBadge,
                      selected && styles.codeBadgeSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.codeBadgeText,
                        selected && styles.codeBadgeTextSelected,
                      ]}
                    >
                      {NICHE_CODES[niche]}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.radioOuter,
                      selected && styles.radioOuterSelected,
                    ]}
                  >
                    {selected ? <View style={styles.radioInner} /> : null}
                  </View>
                </View>

                <View style={styles.cardBody}>
                  <Text
                    style={[
                      styles.cardTitle,
                      selected && styles.cardTitleSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {niche}
                  </Text>
                  <Text
                    style={[
                      styles.cardSubtitle,
                      selected && styles.cardSubtitleSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {NICHE_SUBTITLES[niche]}
                  </Text>
                </View>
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
              scaleTo={0.96}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              {selected ? <View style={styles.chipDot} /> : null}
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
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
      gap: spacing.sm,
    },
    label: {
      ...typography.label,
      color: colors.textSecondary,
    },
    selectedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    selectedDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.primaryText,
    },
    selectedPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.pill,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.onPrimary,
    },
    chipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextSelected: {
      color: colors.onPrimary,
      fontWeight: '700',
    },
    cardGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    cardItem: {
      flexGrow: 1,
      flexBasis: '46%',
      minHeight: 82,
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderRadius: radii.md,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      gap: spacing.sm,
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
    codeBadge: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    codeBadgeSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    codeBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.6,
      color: colors.textMuted,
    },
    codeBadgeTextSelected: {
      color: colors.onPrimary,
    },
    cardBody: {
      gap: 2,
    },
    cardTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    cardTitleSelected: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    cardSubtitle: {
      ...typography.caption,
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: '400',
    },
    cardSubtitleSelected: {
      color: colors.textSecondary,
      fontWeight: '500',
    },
    radioOuter: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    radioOuterSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    radioInner: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.onPrimary,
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