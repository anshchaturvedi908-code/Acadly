import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { radii, spacing, type ThemeColors } from './theme';
import { useThemeStyles } from './ThemeContext';

interface BannerProps {
  message: string;
  tone?: 'error' | 'success';
}

export function StatusBanner({ message, tone = 'error' }: BannerProps) {
  const styles = useThemeStyles(createStyles);
  const isError = tone === 'error';

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.container,
        isError ? styles.errorBg : styles.successBg,
      ]}
    >
      <Text style={[styles.text, isError ? styles.errorText : styles.successText]}>
        {message}
      </Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      padding: spacing.md,
      borderRadius: radii.md,
      marginBottom: spacing.lg,
      borderWidth: 1,
    },
    errorBg: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
    },
    successBg: {
      backgroundColor: colors.successSoft,
      borderColor: colors.successBorder,
    },
    text: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: '500',
    },
    errorText: {
      color: colors.dangerText,
    },
    successText: {
      color: colors.successText,
    },
  });
