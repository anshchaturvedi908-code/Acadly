import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from './Button';
import { hairline, radii, spacing, type ThemeColors, typography } from './theme';
import { useThemeStyles } from './ThemeContext';

interface FeatureErrorBoundaryProps {
  featureName: string;
  children: React.ReactNode;
  onReset?: () => void;
}

interface FeatureErrorBoundaryState {
  hasError: boolean;
}

function ErrorFallbackView({
  featureName,
  onReset,
}: {
  featureName: string;
  onReset: () => void;
}) {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Session Protected</Text>
        </View>
        <Text style={styles.title}>{featureName} hit an unexpected issue</Text>
        <Text style={styles.body}>
          Your session and saved data are safe. Tap below to reload this
          section.
        </Text>
        <Button label="Reload Section" onPress={onReset} />
      </View>
    </View>
  );
}

/**
 * Isolates rendering/runtime errors inside each feature tab so a single screen
 * crash never brings down the rest of StudySync.
 */
export class FeatureErrorBoundary extends React.Component<
  FeatureErrorBoundaryProps,
  FeatureErrorBoundaryState
> {
  override state: FeatureErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): FeatureErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.error(`[${this.props.featureName}] UI boundary caught:`, error.message);
    }
  }

  private handleReset = () => {
    this.props.onReset?.();
    this.setState({ hasError: false });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <ErrorFallbackView
          featureName={this.props.featureName}
          onReset={this.handleReset}
        />
      );
    }

    return this.props.children;
  }
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    card: {
      width: '100%',
      ...hairline.card(colors),
      padding: spacing.xl,
    },
    badge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      marginBottom: spacing.md,
    },
    badgeText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.accentText,
    },
    title: {
      ...typography.heading,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    body: {
      ...typography.body,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
  });
