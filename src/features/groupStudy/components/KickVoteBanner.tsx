import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, radii, spacing, type ThemeColors, useThemeStyles } from '@shared/ui';

import type { ActiveKickVote } from '../types';

interface KickVoteBannerProps {
  vote: ActiveKickVote;
  isTargetedUser: boolean;
  hasVoted: boolean;
  isSubmitting: boolean;
  onCastVote: (voteId: string, choice: 'yes' | 'no') => void;
}

export function KickVoteBanner({
  vote,
  isTargetedUser,
  hasVoted,
  isSubmitting,
  onCastVote,
}: KickVoteBannerProps) {
  const styles = useThemeStyles(createStyles);
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(
      0,
      Math.ceil((new Date(vote.expiresAt).getTime() - Date.now()) / 1000),
    ),
  );

  useEffect(() => {
    const computeRemaining = () =>
      Math.max(
        0,
        Math.ceil((new Date(vote.expiresAt).getTime() - Date.now()) / 1000),
      );

    setSecondsLeft(computeRemaining());
    const interval = setInterval(() => {
      setSecondsLeft(computeRemaining());
    }, 500);

    return () => clearInterval(interval);
  }, [vote.expiresAt, vote.voteId]);

  const votesNeeded = Math.floor(vote.activeMemberCount / 2) + 1;

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <View style={styles.headerRow}>
        <Text style={styles.title}>
          Anonymous Vote to Remove {vote.targetDisplayName}
        </Text>
        <Text style={styles.timer}>{secondsLeft}s</Text>
      </View>

      <Text style={styles.progress}>
        Yes votes: {vote.yesCount} / {votesNeeded} needed (&gt;50% of{' '}
        {vote.activeMemberCount} members)
      </Text>

      {isTargetedUser ? (
        <Text style={styles.note}>
          Members are voting on your participation in this session.
        </Text>
      ) : hasVoted ? (
        <Text style={styles.note}>Your anonymous vote has been recorded.</Text>
      ) : (
        <View style={styles.actions}>
          <Button
            label="Vote Yes"
            variant="danger"
            loading={isSubmitting}
            onPress={() => onCastVote(vote.voteId, 'yes')}
            style={styles.actionButton}
          />
          <Button
            label="Vote No"
            variant="secondary"
            disabled={isSubmitting}
            onPress={() => onCastVote(vote.voteId, 'no')}
            style={styles.actionButton}
          />
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    banner: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
      borderWidth: 1,
      borderRadius: radii.md,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xs,
    },
    title: {
      flex: 1,
      fontSize: 14,
      fontWeight: '700',
      color: colors.dangerText,
      marginRight: spacing.sm,
    },
    timer: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.dangerText,
    },
    progress: {
      fontSize: 13,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    note: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    actions: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    actionButton: {
      flex: 1,
      minHeight: 40,
      paddingVertical: spacing.xs,
    },
  });
