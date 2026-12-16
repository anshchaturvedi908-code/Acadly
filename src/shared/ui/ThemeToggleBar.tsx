import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  hairline,
  radii,
  spacing,
  type ThemeColors,
  type ThemeMode,
  typography,
} from './theme';
import { useTheme, useThemeStyles } from './ThemeContext';

const THEME_OPTIONS: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const TRACK_PADDING = 4;

/**
 * Animated segmented control allowing System, Light, or Dark theme selection
 * with a sliding elevated indicator pill.
 */
export function ThemeToggleBar({
  compact = false,
  embedded = false,
}: {
  compact?: boolean;
  embedded?: boolean;
}) {
  const { isDark, themeMode, resolvedTheme, setThemeMode } = useTheme();
  const styles = useThemeStyles(createStyles);
  const [trackWidth, setTrackWidth] = useState(0);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const hasPositionedRef = useRef(false);

  const activeIndex = Math.max(
    0,
    THEME_OPTIONS.findIndex((option) => option.id === themeMode),
  );
  const segmentWidth =
    trackWidth > TRACK_PADDING * 2
      ? (trackWidth - TRACK_PADDING * 2) / THEME_OPTIONS.length
      : 0;

  useEffect(() => {
    if (segmentWidth <= 0) {
      return;
    }
    const targetX = activeIndex * segmentWidth;
    if (!hasPositionedRef.current) {
      slideAnim.setValue(targetX);
      hasPositionedRef.current = true;
      return;
    }
    Animated.spring(slideAnim, {
      toValue: targetX,
      stiffness: 360,
      damping: 28,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [activeIndex, segmentWidth, slideAnim]);

  const control = (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>Appearance</Text>
        <Text style={styles.meta}>
          {themeMode === 'system'
            ? `System · ${resolvedTheme === 'dark' ? 'Dark' : 'Light'}`
            : `${resolvedTheme === 'dark' ? 'Dark' : 'Light'} studio`}
        </Text>
      </View>

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="App appearance theme"
        onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
        style={styles.track}
      >
        {segmentWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activePill,
              isDark ? styles.activePillDark : styles.activePillLight,
              {
                width: segmentWidth,
                transform: [{ translateX: slideAnim }],
              },
            ]}
          />
        ) : null}

        {THEME_OPTIONS.map((option) => {
          const selected = themeMode === option.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityLabel={`${option.label} theme`}
              accessibilityState={{ selected }}
              hitSlop={4}
              onPress={() => setThemeMode(option.id)}
              style={styles.segment}
            >
              <Text
                style={[
                  styles.segmentText,
                  selected && styles.segmentTextSelected,
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  if (embedded) {
    return control;
  }

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>{control}</View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.lg,
    },
    cardCompact: {
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
      gap: spacing.sm,
    },
    title: {
      ...typography.label,
      color: colors.text,
    },
    meta: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    track: {
      flexDirection: 'row',
      alignItems: 'center',
      position: 'relative',
      backgroundColor: colors.surfaceMuted,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: TRACK_PADDING,
    },
    activePill: {
      position: 'absolute',
      top: TRACK_PADDING,
      bottom: TRACK_PADDING,
      left: TRACK_PADDING,
      backgroundColor: colors.surface,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: colors.border,
    },
    activePillLight: {
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
      elevation: 2,
    },
    activePillDark: {
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.35,
      shadowRadius: 3,
      elevation: 2,
    },
    segment: {
      flex: 1,
      minHeight: 40,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextSelected: {
      color: colors.text,
      fontWeight: '700',
    },
  });
