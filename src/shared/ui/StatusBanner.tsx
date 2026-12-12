import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing } from './theme';

interface BannerProps {
  message: string;
  tone?: 'error' | 'success';
}

export function StatusBanner({ message, tone = 'error' }: BannerProps) {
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

const styles = StyleSheet.create({
  container: {
    padding: spacing.md,
    borderRadius: radii.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
  },
  errorBg: {
    backgroundColor: colors.dangerSoft,
    borderColor: '#FECACA',
  },
  successBg: {
    backgroundColor: colors.successSoft,
    borderColor: '#BBF7D0',
  },
  text: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  errorText: {
    color: colors.danger,
  },
  successText: {
    color: colors.success,
  },
});
