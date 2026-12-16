import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

import { PressableScale } from './PressableScale';
import { radii, spacing, type ThemeColors } from './theme';
import { useTheme, useThemeStyles } from './ThemeContext';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * Tactile multi-variant button with locked intrinsic width during loading transitions.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const isDisabled = disabled || loading;
  const loadingProgress = useRef(new Animated.Value(loading ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(loadingProgress, {
      toValue: loading ? 1 : 0,
      duration: 140,
      useNativeDriver: true,
    }).start();
  }, [loading, loadingProgress]);

  const labelOpacity = loadingProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  const spinnerColor =
    variant === 'primary'
      ? colors.onPrimary
      : variant === 'danger'
        ? colors.onDanger
        : colors.primaryText;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      scaleTo={0.97}
      style={[
        styles.base,
        styles[variant],
        isDisabled && styles.disabled,
        style,
      ]}
    >
      <View style={styles.contentWrap}>
        {/* Keep label in flow at zero opacity while loading so width never jitters. */}
        <Animated.View
          style={{ opacity: labelOpacity }}
          accessibilityElementsHidden={loading}
          importantForAccessibility={loading ? 'no-hide-descendants' : 'auto'}
        >
          <Text style={[styles.label, styles[`${variant}Label`]]}>
            {label}
          </Text>
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[styles.spinnerOverlay, { opacity: loadingProgress }]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={spinnerColor} />
          ) : null}
        </Animated.View>
      </View>
    </PressableScale>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    base: {
      minHeight: 50,
      borderRadius: radii.lg,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    primary: {
      backgroundColor: colors.primary,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    secondary: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    ghost: {
      backgroundColor: 'transparent',
    },
    danger: {
      backgroundColor: colors.danger,
      borderWidth: 1,
      borderColor: colors.danger,
    },
    disabled: {
      opacity: 0.52,
    },
    contentWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    spinnerOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      fontSize: 15,
      fontWeight: '700',
      letterSpacing: 0.1,
      textAlign: 'center',
    },
    primaryLabel: {
      color: colors.onPrimary,
    },
    secondaryLabel: {
      color: colors.text,
    },
    ghostLabel: {
      color: colors.primaryText,
    },
    dangerLabel: {
      color: colors.onDanger,
    },
  });