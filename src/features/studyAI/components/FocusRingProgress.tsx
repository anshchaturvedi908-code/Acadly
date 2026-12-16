import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { type ThemeColors } from '@shared/ui';
import { useTheme, useThemeStyles } from '@shared/ui';

interface FocusRingProgressProps {
  /** Progress fraction between 0 (just started) and 1 (complete). */
  progress: number;
  size?: number;
  strokeWidth?: number;
  breathing?: boolean;
  children?: React.ReactNode;
}

/**
 * Pure React Native circular progress ring with gentle studio breathing halo.
 */
export function FocusRingProgress({
  progress,
  size = 248,
  strokeWidth = 8,
  breathing = true,
  children,
}: FocusRingProgressProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const clamped = Math.max(0, Math.min(1, progress));
  const half = size / 2;

  const rightDeg = -135 + Math.min(clamped, 0.5) * 2 * 180;
  const leftDeg = -135 + Math.max(0, clamped - 0.5) * 2 * 180;

  const breathAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!breathing) {
      breathAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathAnim, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathAnim, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [breathAnim, breathing]);

  const haloScale = breathAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.04],
  });
  const haloOpacity = breathAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.32, 0.1],
  });

  const ringBaseStyle = {
    width: size,
    height: size,
    borderRadius: half,
    borderWidth: strokeWidth,
  };

  return (
    <View style={[styles.outerWrap, { width: size + 24, height: size + 24 }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.halo,
          {
            width: size + 16,
            height: size + 16,
            borderRadius: (size + 16) / 2,
            borderColor: colors.primaryBorder,
            opacity: breathing ? haloOpacity : 0,
            transform: [{ scale: haloScale }],
          },
        ]}
      />

      <View style={[styles.ringContainer, { width: size, height: size }]}>
        <View
          style={[
            ringBaseStyle,
            {
              position: 'absolute',
              borderColor: colors.surfaceMuted,
              backgroundColor: colors.surface,
            },
          ]}
        />

        {/* Right half arc (0% -> 50%) */}
        <View
          style={[styles.halfClip, { right: 0, width: half, height: size }]}
        >
          <View
            style={[
              ringBaseStyle,
              {
                position: 'absolute',
                left: -half,
                borderTopColor: colors.primaryText,
                borderRightColor: colors.primaryText,
                borderBottomColor: 'transparent',
                borderLeftColor: 'transparent',
                transform: [{ rotate: `${rightDeg}deg` }],
              },
            ]}
          />
        </View>

        {/* Left half arc (50% -> 100%) */}
        {clamped > 0.5 ? (
          <View
            style={[styles.halfClip, { left: 0, width: half, height: size }]}
          >
            <View
              style={[
                ringBaseStyle,
                {
                  position: 'absolute',
                  left: 0,
                  borderBottomColor: colors.primaryText,
                  borderLeftColor: colors.primaryText,
                  borderTopColor: 'transparent',
                  borderRightColor: 'transparent',
                  transform: [{ rotate: `${leftDeg}deg` }],
                },
              ]}
            />
          </View>
        ) : null}

        <View
          style={[
            styles.centerContent,
            {
              inset: strokeWidth + 8,
            },
          ]}
        >
          {children}
        </View>
      </View>
    </View>
  );
}

const createStyles = (_colors: ThemeColors) =>
  StyleSheet.create({
    outerWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    halo: {
      position: 'absolute',
      borderWidth: 1,
    },
    ringContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    halfClip: {
      position: 'absolute',
      top: 0,
      overflow: 'hidden',
    },
    centerContent: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
  });
