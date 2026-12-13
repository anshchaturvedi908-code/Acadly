import React, { Suspense } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { type ThemeColors } from './theme';
import { useTheme, useThemeStyles } from './ThemeContext';

function LazyFallback() {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.fallback}>
      <ActivityIndicator size="large" color={colors.primaryText} />
    </View>
  );
}

/**
 * Wraps a React.lazy screen component in a Suspense boundary for React Navigation.
 */
export function withLazyScreen<P extends object>(
  LazyComponent: React.LazyExoticComponent<React.ComponentType<P>>,
) {
  return function LazyScreenWrapper(props: P) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <LazyComponent {...props} />
      </Suspense>
    );
  };
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    fallback: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
  });
