import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useIsOffline } from '@shared/api';

import { colors, spacing } from './theme';

export function OfflineBanner() {
  const isOffline = useIsOffline();

  if (!isOnlineGuard(isOffline)) {
    return null;
  }

  return (
    <View accessibilityRole="alert" style={styles.banner}>
      <Text style={styles.text}>
        Offline mode — showing cached data. Live rooms, AI generation, and sync
        resume when connected.
      </Text>
    </View>
  );
}

function isOnlineGuard(offline: boolean): boolean {
  return offline;
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#FEF3C7',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
    textAlign: 'center',
  },
});
