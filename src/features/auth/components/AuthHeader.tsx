import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  radii,
  spacing,
  type ThemeColors,
  typography,
  useThemeStyles,
} from '@shared/ui';

interface AuthHeaderProps {
  title: string;
  subtitle: string;
  compactTop?: boolean;
}

/**
 * Obsidian Focus Studio auth hero header with precision timer monogram and live tag.
 */
export function AuthHeader({
  title,
  subtitle,
  compactTop = false,
}: AuthHeaderProps) {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={[styles.heroCard, compactTop && styles.heroCardCompact]}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.markBadge} accessibilityElementsHidden>
            <View style={styles.markCrown} />
            <View style={styles.markDial}>
              <View style={styles.markHandV} />
              <View style={styles.markHandH} />
            </View>
          </View>
          <Text style={styles.brandName}>StudySync</Text>
        </View>

        <View style={styles.studioPill}>
          <View style={styles.studioDot} />
          <Text style={styles.studioPillText}>Focus Studio</Text>
        </View>
      </View>

      <View style={styles.copyBlock}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    heroCard: {
      backgroundColor: colors.timerCard,
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
      borderRadius: 22,
      padding: spacing.lg,
      marginTop: spacing.xs,
      marginBottom: spacing.lg,
      gap: spacing.md,
    },
    heroCardCompact: {
      paddingVertical: spacing.md,
      marginBottom: spacing.md,
      gap: spacing.sm,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    markBadge: {
      width: 30,
      height: 30,
      borderRadius: radii.sm,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    markCrown: {
      width: 6,
      height: 2,
      borderRadius: 1,
      backgroundColor: colors.onPrimary,
      marginBottom: 1,
    },
    markDial: {
      width: 15,
      height: 15,
      borderRadius: 7.5,
      borderWidth: 1.75,
      borderColor: colors.onPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    markHandV: {
      position: 'absolute',
      top: 2.5,
      width: 1.6,
      height: 4.5,
      borderRadius: 1,
      backgroundColor: colors.onPrimary,
    },
    markHandH: {
      position: 'absolute',
      right: 2.5,
      width: 4,
      height: 1.6,
      borderRadius: 1,
      backgroundColor: colors.timerCardAccent,
    },
    brandName: {
      ...typography.subheading,
      color: colors.timerCardText,
      letterSpacing: 0.2,
    },
    studioPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 4,
    },
    studioDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.timerCardAccent,
    },
    studioPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    copyBlock: {
      gap: spacing.xs,
    },
    title: {
      ...typography.display,
      fontSize: 25,
      lineHeight: 31,
      color: colors.timerCardText,
    },
    subtitle: {
      ...typography.body,
      fontSize: 13.5,
      lineHeight: 20,
      color: colors.timerCardLabel,
    },
  });