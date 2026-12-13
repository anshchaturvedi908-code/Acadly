import React from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';

import { Button, radii, spacing, type ThemeColors, useThemeStyles } from '@shared/ui';

import { CRISIS_HELPLINES } from '../utils/wellbeingSafety';

interface CrisisHelplineBannerProps {
  prominent?: boolean;
}

export function CrisisHelplineBanner({
  prominent = true,
}: CrisisHelplineBannerProps) {
  const styles = useThemeStyles(createStyles);

  const handleCall = async (name: string, number: string, telUri: string) => {
    try {
      const supported = await Linking.canOpenURL(telUri);
      if (!supported) {
        Alert.alert(
          name,
          `Calling is not supported on this device. Please dial ${number} directly from any phone.`,
        );
        return;
      }
      await Linking.openURL(telUri);
    } catch {
      Alert.alert(
        name,
        `Unable to open the phone dialer. Please dial ${number} directly from any phone.`,
      );
    }
  };

  return (
    <View
      accessibilityRole="alert"
      style={[styles.container, prominent ? styles.urgent : styles.subtle]}
    >
      <Text style={[styles.title, prominent && styles.urgentTitle]}>
        {prominent
          ? 'Immediate Support Available — You Are Not Alone'
          : '24/7 Confidential Crisis Support'}
      </Text>
      <Text style={styles.body}>
        If you are experiencing severe distress or thoughts of self-harm, please
        reach out right away to {CRISIS_HELPLINES.primaryIndia.name}.
      </Text>
      <View style={styles.actions}>
        <Button
          label={`Call Tele-MANAS ${CRISIS_HELPLINES.primaryIndia.number}`}
          variant="danger"
          onPress={() =>
            void handleCall(
              CRISIS_HELPLINES.primaryIndia.name,
              CRISIS_HELPLINES.primaryIndia.number,
              CRISIS_HELPLINES.primaryIndia.telUri,
            )
          }
          style={styles.callButton}
        />
        <Button
          label={`Kiran ${CRISIS_HELPLINES.secondaryIndia.number}`}
          variant="secondary"
          onPress={() =>
            void handleCall(
              CRISIS_HELPLINES.secondaryIndia.name,
              CRISIS_HELPLINES.secondaryIndia.number,
              CRISIS_HELPLINES.secondaryIndia.telUri,
            )
          }
          style={styles.callButton}
        />
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      borderRadius: radii.lg,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      borderWidth: 1,
    },
    urgent: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorderStrong,
    },
    subtle: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    urgentTitle: {
      color: colors.dangerText,
    },
    body: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
      marginBottom: spacing.md,
    },
    actions: {
      gap: spacing.sm,
    },
    callButton: {
      minHeight: 44,
    },
  });
