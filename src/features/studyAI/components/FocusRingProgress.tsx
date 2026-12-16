import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { type ThemeColors, useTheme, useThemeStyles } from '@shared/ui';

interface FocusRingProgressProps {
  /** Progress fraction between 0 (just started) and 1 (complete). */
  progress: number;
  size?: number;
  strokeWidth?: number;
  breathing?: boolean;
  accentColor?: string;
  trackColor?: string;
  surfaceColor?: string;
  children?: React.ReactNode;
}

/**
 * Pure React Native circular focus dial with subtle breathing studio halo
 * and crisp inner bezel ring.
 */
export function FocusRingProgress({
  progress,
  size = 256,
  strokeWidth = 9,
  breathing = true,
  accentColor,
  trackColor,
  surfaceColor,
  children,
}: FocusRingProgressProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const clamped = Math.max(0, Math.min(1, progress));
  const half = size / 2;

  const activeStroke = accentColor ?? colors.primaryText;
  const idleTrack = trackColor ?? colors.surfaceMuted;
  const dialSurface = surfaceColor ?? colors.surface;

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
    outputRange: [1, 1.05],
  });
  const haloOpacity = breathAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.34, 0.08],
  });

  const ringBaseStyle = {
    width: size,
    height: size,
    borderRadius: half,
    borderWidth: strokeWidth,
  };

  const innerBezelSize = size - strokeWidth * 2 - 14;
  const centerInset = strokeWidth + 12;

  return (
    <View style={[styles.outerWrap, { width: size + 28, height: size + 28 }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.halo,
          {
            width: size + 18,
            height: size + 18,
            borderRadius: (size + 18) / 2,
            borderColor: activeStroke,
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
              borderColor: idleTrack,
              backgroundColor: dialSurface,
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
                borderTopColor: activeStroke,
                borderRightColor: activeStroke,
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
                  borderBottomColor: activeStroke,
                  borderLeftColor: activeStroke,
                  borderTopColor: 'transparent',
                  borderRightColor: 'transparent',
                  transform: [{ rotate: `${leftDeg}deg` }],
                },
              ]}
            />
          </View>
        ) : null}

        {/* Subtle precision inner bezel */}
        <View
          pointerEvents="none"
          style={[
            styles.innerBezel,
            {
              width: innerBezelSize,
              height: innerBezelSize,
              borderRadius: innerBezelSize / 2,
            },
          ]}
        />

        <View
          style={[
            styles.centerContent,
            {
              top: centerInset,
              right: centerInset,
              bottom: centerInset,
              left: centerInset,
            },
          ]}
        >
          {children}
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    outerWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    halo: {
      position: 'absolute',
      borderWidth: 1.5,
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
    innerBezel: {
      position: 'absolute',
      borderWidth: 1,
      borderColor: colors.border,
      opacity: 0.65,
    },
    centerContent: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
    },
  });