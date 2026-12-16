import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { triggerNetworkRecheck, useIsOffline } from '@shared/api';

import { PressableScale } from './PressableScale';
import { radii, spacing, type ThemeColors, typography } from './theme';
import { useTheme, useThemeStyles } from './ThemeContext';

/**
 * Compact top studio status pill displayed when offline with tap-to-retry feedback.
 */
export function OfflineBanner() {
  const isOffline = useIsOffline();
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const [rechecking, setRechecking] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isOffline) {
      setRechecking(false);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    }
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [isOffline]);

  if (!isOffline) {
    return null;
  }

  const handlePress = () => {
    if (rechecking) {
      return;
    }
    setRechecking(true);
    triggerNetworkRecheck();
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = setTimeout(() => {
      setRechecking(false);
      timeoutRef.current = null;
    }, 900);
  };

  return (
    <View style={styles.wrapper}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Offline mode status pill. Tap to retry connection."
        accessibilityState={{ busy: rechecking }}
        hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
        onPress={handlePress}
        scaleTo={0.97}
        style={[styles.pill, rechecking && styles.pillRechecking]}
      >
        {rechecking ? (
          <ActivityIndicator size="small" color={colors.warningText} />
        ) : (
          <View style={styles.dot} />
        )}
        <Text style={styles.text} numberOfLines={1} ellipsizeMode="tail">
          {rechecking ? 'Checking connection...' : 'Offline mode'}
        </Text>
        {!rechecking ? (
          <View style={styles.retryBadge}>
            <Text style={styles.retryBadgeText}>Retry</Text>
          </View>
        ) : null}
      </PressableScale>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xs,
      paddingBottom: spacing.xs,
      backgroundColor: colors.background,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 36,
      paddingLeft: spacing.md,
      paddingRight: spacing.xs,
      paddingVertical: 4,
      borderRadius: radii.pill,
      backgroundColor: colors.warningSoft,
      borderWidth: 1,
      borderColor: colors.warningBorder,
    },
    pillRechecking: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      paddingRight: spacing.md,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.warningText,
    },
    text: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.warningText,
    },
    retryBadge: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.warningBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
    },
    retryBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.warningText,
    },
  });