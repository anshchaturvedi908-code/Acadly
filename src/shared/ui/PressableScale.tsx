import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps
  extends Omit<PressableProps, 'style' | 'children'> {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Target spring scale while pressed (defaults to 0.97). */
  scaleTo?: number;
}

/**
 * Tactile pressable wrapper that springs smoothly to `scaleTo` using the native driver.
 */
export function PressableScale({
  children,
  style,
  scaleTo = 0.97,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: PressableScaleProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (disabled) {
      Animated.spring(scaleAnim, {
        toValue: 1,
        speed: 32,
        bounciness: 4,
        useNativeDriver: true,
      }).start();
    }
  }, [disabled, scaleAnim]);

  const handlePressIn: PressableProps['onPressIn'] = (event) => {
    if (!disabled) {
      Animated.spring(scaleAnim, {
        toValue: scaleTo,
        speed: 38,
        bounciness: 3,
        useNativeDriver: true,
      }).start();
    }
    onPressIn?.(event);
  };

  const handlePressOut: PressableProps['onPressOut'] = (event) => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      speed: 28,
      bounciness: 5,
      useNativeDriver: true,
    }).start();
    onPressOut?.(event);
  };

  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[style, { transform: [{ scale: scaleAnim }] }]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}
