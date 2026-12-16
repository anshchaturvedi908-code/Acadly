import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { radii, spacing, type ThemeColors } from './theme';
import { useThemeStyles } from './ThemeContext';

interface BannerProps {
  message: string;
  tone?: 'error' | 'success';
}

/**
 * Inline focus-studio status callout with status indicator dot and crisp left accent bar.
 */
export function StatusBanner({ message, tone = 'error' }: BannerProps) {
  const styles = useThemeStyles(createStyles);
  const isError = tone === 'error';

  return (
    <View
      accessibilityRole="alert"
      style={[styles.container, isError ? styles.errorBg : styles.successBg]}
    >
      <View
        style={[styles.dot, isError ? styles.errorDot : styles.successDot]}
        accessibilityElementsHidden
      />
      <Text
        style={[styles.text, isError ? styles.errorText : styles.successText]}
      >
        {message}
      </Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderRadius: radii.md,
      marginBottom: spacing.lg,
      borderWidth: 1,
      borderLeftWidth: 3.5,
    },
    errorBg: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
      borderLeftColor: colors.danger,
    },
    successBg: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
      borderLeftColor: colors.success,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      marginTop: 6,
    },
    errorDot: {
      backgroundColor: colors.dangerText,
    },
    successDot: {
      backgroundColor: colors.successText,
    },
    text: {
      flex: 1,
      fontSize: 13,
      lineHeight: 19,
      fontWeight: '600',
    },
    errorText: {
      color: colors.dangerText,
    },
    successText: {
      color: colors.successText,
    },
  });