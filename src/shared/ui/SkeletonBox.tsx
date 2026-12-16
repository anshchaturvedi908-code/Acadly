import React, { useEffect, useRef } from 'react';
import {
  Animated,
  type DimensionValue,
  Easing,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import { radii, type ThemeColors } from './theme';
import { useTheme, useThemeStyles } from './ThemeContext';

export interface SkeletonBoxProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Calm stationery shimmer placeholder used inside loading skeletons.
 */
export function SkeletonBox({
  width = '100%',
  height = 16,
  borderRadius = radii.sm,
  style,
}: SkeletonBoxProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const shimmerAnim = useRef(new Animated.Value(0.2)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 0.9,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0.2,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [shimmerAnim]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.base,
        {
          width,
          height,
          borderRadius,
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: colors.skeletonHighlight,
            opacity: shimmerAnim,
          },
        ]}
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    base: {
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
  });
