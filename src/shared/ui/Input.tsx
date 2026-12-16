import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';

import {
  radii,
  spacing,
  tabularNums,
  type ThemeColors,
  typography,
} from './theme';
import { useTheme, useThemeStyles } from './ThemeContext';

interface InputProps extends TextInputProps {
  label: string;
  error?: string | null;
  helperText?: string;
  labelActionLabel?: string;
  onLabelActionPress?: () => void;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Editorial form input with animated focus border transition, generous padding,
 * clear label hierarchy, optional inline header action, and inline validation.
 */
export const Input = React.forwardRef<TextInput, InputProps>(function Input(
  {
    label,
    error,
    helperText,
    labelActionLabel,
    onLabelActionPress,
    containerStyle,
    style,
    accessibilityLabel,
    autoCorrect,
    keyboardType,
    onFocus,
    onBlur,
    ...props
  },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const focusAnim = useRef(new Animated.Value(0)).current;

  const hasError = Boolean(error);
  const isNumericInput =
    keyboardType === 'numeric' ||
    keyboardType === 'number-pad' ||
    keyboardType === 'decimal-pad';

  const resolvedAutoCorrect =
    autoCorrect ??
    (keyboardType === 'email-address' || keyboardType === 'url'
      ? false
      : undefined);

  useEffect(() => {
    Animated.timing(focusAnim, {
      toValue: focused ? 1 : 0,
      duration: 160,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [focused, focusAnim]);

  const animatedBorderColor = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.border, colors.borderFocused],
  });

  return (
    <View style={[styles.container, containerStyle]}>
      <View style={styles.labelRow}>
        <Text
          style={[
            styles.label,
            focused && !hasError && styles.labelFocused,
            hasError && styles.labelError,
          ]}
        >
          {label}
        </Text>

        {labelActionLabel && onLabelActionPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={labelActionLabel}
            hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
            onPress={onLabelActionPress}
          >
            <Text style={styles.labelAction}>{labelActionLabel}</Text>
          </Pressable>
        ) : null}
      </View>

      <Animated.View
        style={[
          styles.fieldFrame,
          hasError
            ? styles.fieldFrameError
            : { borderColor: animatedBorderColor },
        ]}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={accessibilityLabel ?? label}
          placeholderTextColor={colors.textMuted}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          keyboardType={keyboardType}
          autoCorrect={resolvedAutoCorrect}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.input, isNumericInput && tabularNums, style]}
          {...props}
        />
      </Animated.View>

      {error ? (
        <View style={styles.errorRow} accessibilityRole="alert">
          <View style={styles.errorDot} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginBottom: spacing.lg,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xs,
    },
    label: {
      ...typography.label,
      color: colors.text,
    },
    labelFocused: {
      color: colors.primaryText,
    },
    labelError: {
      color: colors.dangerText,
    },
    labelAction: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.primaryText,
    },
    fieldFrame: {
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: radii.md,
      overflow: 'hidden',
    },
    fieldFrameError: {
      borderColor: colors.dangerText,
      backgroundColor: colors.dangerSoft,
    },
    input: {
      minHeight: 48,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      fontSize: 15,
      lineHeight: 20,
      color: colors.text,
    },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
    errorDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.dangerText,
    },
    errorText: {
      flex: 1,
      ...typography.caption,
      color: colors.dangerText,
    },
    helperText: {
      marginTop: spacing.xs,
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
  });
