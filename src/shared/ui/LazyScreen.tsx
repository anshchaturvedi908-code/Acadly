import React, { Suspense } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SkeletonBox } from './SkeletonBox';
import { hairline, radii, spacing, type ThemeColors } from './theme';
import { useThemeStyles } from './ThemeContext';

function LazyFallback() {
  const styles = useThemeStyles(createStyles);

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'left', 'right']}
      accessibilityLabel="Loading screen"
    >
      <View style={styles.container}>
        <View style={styles.headerBlock}>
          <SkeletonBox width={88} height={14} borderRadius={radii.pill} />
          <SkeletonBox width="64%" height={28} borderRadius={radii.sm} />
          <SkeletonBox width="86%" height={14} borderRadius={radii.sm} />
        </View>

        <View style={styles.card}>
          <SkeletonBox width="48%" height={18} borderRadius={radii.sm} />
          <SkeletonBox width="92%" height={14} borderRadius={radii.sm} />
          <SkeletonBox width="74%" height={14} borderRadius={radii.sm} />
          <SkeletonBox
            width="100%"
            height={48}
            borderRadius={radii.md}
            style={styles.buttonSkeleton}
          />
        </View>

        <View style={styles.card}>
          <SkeletonBox width="40%" height={16} borderRadius={radii.sm} />
          <View style={styles.row}>
            <SkeletonBox width={44} height={44} borderRadius={radii.pill} />
            <View style={styles.rowText}>
              <SkeletonBox width="58%" height={14} borderRadius={radii.sm} />
              <SkeletonBox width="36%" height={12} borderRadius={radii.sm} />
            </View>
          </View>
          <View style={styles.row}>
            <SkeletonBox width={44} height={44} borderRadius={radii.pill} />
            <View style={styles.rowText}>
              <SkeletonBox width="52%" height={14} borderRadius={radii.sm} />
              <SkeletonBox width="42%" height={12} borderRadius={radii.sm} />
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

/**
 * Wraps a React.lazy screen component in a Suspense boundary with a cohesive skeleton fallback.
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
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    container: {
      flex: 1,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.xl,
      gap: spacing.lg,
    },
    headerBlock: {
      gap: spacing.sm,
      marginBottom: spacing.xs,
    },
    card: {
      ...hairline.card(colors),
      padding: spacing.lg,
      gap: spacing.md,
    },
    buttonSkeleton: {
      marginTop: spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    rowText: {
      flex: 1,
      gap: spacing.sm,
    },
  });
