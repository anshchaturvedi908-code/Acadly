import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';

import { radii, spacing, type ThemeColors } from './theme';
import { useTheme, useThemeStyles } from './ThemeContext';

interface InputProps extends TextInputProps {
  label: string;
  error?: string | null;
  helperText?: string;
}

export const Input = React.forwardRef<TextInput, InputProps>(function Input(
  { label, error, helperText, style, accessibilityLabel, ...props },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={accessibilityLabel ?? label}
        placeholderTextColor={colors.textMuted}
        keyboardAppearance={isDark ? 'dark' : 'light'}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
        style={[
          styles.input,
          focused && styles.inputFocused,
          error ? styles.inputError : null,
          style,
        ]}
        {...props}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {error}
        </Text>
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
    label: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    input: {
      minHeight: 48,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 15,
      color: colors.text,
    },
    inputFocused: {
      borderColor: colors.borderFocused,
    },
    inputError: {
      borderColor: colors.dangerText,
    },
    errorText: {
      marginTop: spacing.xs,
      fontSize: 12,
      color: colors.dangerText,
    },
    helperText: {
      marginTop: spacing.xs,
      fontSize: 12,
      color: colors.textSecondary,
    },
  });
