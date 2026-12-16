import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { radii, spacing, type ThemeColors, typography } from '@shared/ui';
import { useThemeStyles } from '@shared/ui';

interface AuthHeaderProps {
  title: string;
  subtitle: string;
  compactTop?: boolean;
}

/**
 * Calm editorial header with StudySync notebook monogram and generous breathing room.
 */
export function AuthHeader({
  title,
  subtitle,
  compactTop = false,
}: AuthHeaderProps) {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={[styles.header, compactTop && styles.headerCompact]}>
      <View style={styles.brandRow}>
        <View style={styles.markBadge} accessibilityElementsHidden>
          <View style={styles.markSpine} />
          <View style={styles.markLines}>
            <View style={styles.markLineLong} />
            <View style={styles.markLineShort} />
          </View>
        </View>
        <Text style={styles.brandName}>StudySync</Text>
      </View>

      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    header: {
      marginTop: spacing.lg,
      marginBottom: spacing.xl,
    },
    headerCompact: {
      marginTop: spacing.sm,
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    markBadge: {
      width: 28,
      height: 28,
      borderRadius: radii.sm,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 6,
      gap: 4,
    },
    markSpine: {
      width: 2,
      height: 14,
      borderRadius: 1,
      backgroundColor: colors.onPrimary,
      opacity: 0.7,
    },
    markLines: {
      flex: 1,
      gap: 4,
    },
    markLineLong: {
      width: '100%',
      height: 2,
      borderRadius: 1,
      backgroundColor: colors.onPrimary,
    },
    markLineShort: {
      width: '68%',
      height: 2,
      borderRadius: 1,
      backgroundColor: colors.onPrimary,
      opacity: 0.85,
    },
    brandName: {
      ...typography.label,
      color: colors.textSecondary,
      letterSpacing: 0.4,
    },
    title: {
      ...typography.display,
      fontSize: 28,
      lineHeight: 34,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    subtitle: {
      ...typography.body,
      color: colors.textSecondary,
    },
  });
