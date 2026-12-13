import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useIsOffline } from '@shared/api';

import { spacing, type ThemeColors } from './theme';
import { useThemeStyles } from './ThemeContext';

export function OfflineBanner() {
  const isOffline = useIsOffline();
  const styles = useThemeStyles(createStyles);

  if (!isOffline) {
    return null;
  }

  return (
    <View accessibilityRole="alert" style={styles.banner}>
      <Text style={styles.text}>
        Offline mode — showing cached data. Live rooms, AI generation, and sync
        resume when connected.
      </Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    banner: {
      backgroundColor: colors.warningSoft,
      borderBottomWidth: 1,
      borderBottomColor: colors.warningBorder,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    text: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.warningText,
      textAlign: 'center',
    },
  });
