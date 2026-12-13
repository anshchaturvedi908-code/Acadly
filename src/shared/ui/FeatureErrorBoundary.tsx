import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from './Button';
import { radii, spacing, type ThemeColors } from './theme';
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
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.xl,
      borderWidth: 1,
      borderColor: colors.border,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    body: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
  });
