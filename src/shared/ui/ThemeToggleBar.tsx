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
  { id: 'system', label: 'Auto' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const TRACK_PADDING = 4;

function ModeGlyph({ mode, color }: { mode: ThemeMode; color: string }) {
  if (mode === 'light') {
    return (
      <View style={glyphStyles.box} accessibilityElementsHidden>
        <View style={[glyphStyles.sunRing, { borderColor: color }]} />
        <View style={[glyphStyles.sunCore, { backgroundColor: color }]} />
      </View>
    );
  }
  if (mode === 'dark') {
    return (
      <View style={glyphStyles.box} accessibilityElementsHidden>
        <View style={[glyphStyles.moonOuter, { borderColor: color }]}>
          <View style={[glyphStyles.moonHalf, { backgroundColor: color }]} />
        </View>
      </View>
    );
  }
  return (
    <View style={glyphStyles.box} accessibilityElementsHidden>
      <View style={[glyphStyles.autoRing, { borderColor: color }]}>
        <View style={[glyphStyles.autoDot, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

const glyphStyles = StyleSheet.create({
  box: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sunRing: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  sunCore: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  moonOuter: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1.5,
    overflow: 'hidden',
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  moonHalf: {
    width: 5.5,
    height: '100%',
  },
  autoRing: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  autoDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});

/**
 * Animated segmented control allowing System, Light, or Dark studio selection
 * with a sliding elevated capsule indicator.
 */
export function ThemeToggleBar({
  compact = false,
  embedded = false,
}: {
  compact?: boolean;
  embedded?: boolean;
}) {
  const { colors, isDark, themeMode, resolvedTheme, setThemeMode } = useTheme();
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

  const statusText =
    themeMode === 'system'
      ? `Auto · ${resolvedTheme === 'dark' ? 'Obsidian' : 'Light'}`
      : resolvedTheme === 'dark'
        ? 'Obsidian Dark'
        : 'Crisp Light';

  const control = (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>Appearance</Text>
        <View style={styles.statusPill}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>{statusText}</Text>
        </View>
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
          const tint = selected ? colors.primaryText : colors.textMuted;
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
              <ModeGlyph mode={option.id} color={tint} />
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
    statusPill: {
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
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.primaryText,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
    },
    track: {
      flexDirection: 'row',
      alignItems: 'center',
      position: 'relative',
      backgroundColor: colors.background,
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
      borderColor: colors.primaryBorder,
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
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4,
      shadowRadius: 4,
      elevation: 2,
    },
    segment: {
      flex: 1,
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: spacing.xs,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextSelected: {
      color: colors.primaryText,
      fontWeight: '700',
    },
  });