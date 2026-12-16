import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  PressableScale,
  radii,
  spacing,
  tabularNums,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import type { ActiveKickVote } from '../types';

interface KickVoteBannerProps {
  vote: ActiveKickVote;
  isTargetedUser: boolean;
  hasVoted: boolean;
  isSubmitting: boolean;
  onCastVote: (voteId: string, choice: 'yes' | 'no') => void;
}

const VOTE_WINDOW_MS = 30_000;

/**
 * Obsidian floating room moderation poll for anonymous 30-second removal votes.
 */
export function KickVoteBanner({
  vote,
  isTargetedUser,
  hasVoted,
  isSubmitting,
  onCastVote,
}: KickVoteBannerProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);

  const computeRemainingMs = () =>
    Math.max(0, new Date(vote.expiresAt).getTime() - Date.now());

  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.ceil(computeRemainingMs() / 1000),
  );
  const progressAnim = useRef(
    new Animated.Value(Math.min(1, computeRemainingMs() / VOTE_WINDOW_MS)),
  ).current;

  useEffect(() => {
    const remainingMs = Math.max(
      0,
      new Date(vote.expiresAt).getTime() - Date.now(),
    );
    const initialFraction = Math.min(1, remainingMs / VOTE_WINDOW_MS);
    progressAnim.setValue(initialFraction);

    const anim = Animated.timing(progressAnim, {
      toValue: 0,
      duration: remainingMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.start();

    const syncClock = () => {
      const ms = Math.max(0, new Date(vote.expiresAt).getTime() - Date.now());
      setSecondsLeft(Math.ceil(ms / 1000));
    };

    syncClock();
    const interval = setInterval(syncClock, 500);

    return () => {
      anim.stop();
      clearInterval(interval);
    };
  }, [progressAnim, vote.expiresAt, vote.voteId]);

  const votesNeeded = Math.floor(vote.activeMemberCount / 2) + 1;
  const barWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={[styles.card, isDark ? styles.shadowDark : styles.shadowLight]}
      accessibilityRole="alert"
    >
      <View style={styles.topRow}>
        <View style={styles.titleRow}>
          <View style={styles.alertDot} />
          <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
            Remove {vote.targetDisplayName}?
          </Text>
        </View>
        <View style={styles.timerPill}>
          <Text style={[styles.timerText, tabularNums]}>
            {secondsLeft === 0 ? 'Finalizing' : `${secondsLeft}s`}
          </Text>
        </View>
      </View>

      <View style={styles.track}>
        <Animated.View style={[styles.trackFill, { width: barWidth }]} />
      </View>

      <View style={styles.bottomRow}>
        <Text
          style={[styles.tallyText, tabularNums]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {isTargetedUser
            ? 'Anonymous vote on your participation'
            : hasVoted
              ? `Vote recorded · ${vote.yesCount}/${votesNeeded} yes`
              : `${vote.yesCount}/${votesNeeded} yes needed (>50%)`}
        </Text>

        {!isTargetedUser && !hasVoted ? (
          <View style={styles.pillRow}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Vote yes to remove ${vote.targetDisplayName}`}
              disabled={isSubmitting}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={() => onCastVote(vote.voteId, 'yes')}
              scaleTo={0.95}
              style={[
                styles.votePill,
                styles.yesPill,
                isSubmitting && styles.disabled,
              ]}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={colors.onDanger} />
              ) : (
                <Text style={styles.yesText}>Yes</Text>
              )}
            </PressableScale>

            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Vote no to keep ${vote.targetDisplayName}`}
              disabled={isSubmitting}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={() => onCastVote(vote.voteId, 'no')}
              scaleTo={0.95}
              style={[
                styles.votePill,
                styles.noPill,
                isSubmitting && styles.disabled,
              ]}
            >
              <Text style={styles.noText}>No</Text>
            </PressableScale>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.timerCard,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.videoTileVoteBorder,
      borderLeftWidth: 3.5,
      borderLeftColor: colors.danger,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      gap: spacing.sm,
    },
    shadowLight: {
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.16,
      shadowRadius: 12,
      elevation: 6,
    },
    shadowDark: {
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.5,
      shadowRadius: 12,
      elevation: 6,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    titleRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    alertDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.videoTileAlertText,
    },
    title: {
      flex: 1,
      ...typography.subheading,
      fontSize: 14,
      color: colors.timerCardText,
    },
    timerPill: {
      backgroundColor: colors.videoTileVoteBg,
      borderWidth: 1,
      borderColor: colors.videoTileVoteBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    timerText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.onDanger,
    },
    track: {
      height: 4,
      borderRadius: radii.pill,
      backgroundColor: colors.timerCardBorder,
      overflow: 'hidden',
    },
    trackFill: {
      height: '100%',
      borderRadius: radii.pill,
      backgroundColor: colors.videoTileAlertText,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    tallyText: {
      flex: 1,
      ...typography.caption,
      color: colors.timerCardLabel,
      fontWeight: '400',
    },
    pillRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    votePill: {
      minHeight: 34,
      minWidth: 56,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    yesPill: {
      backgroundColor: colors.videoTileVoteBg,
      borderColor: colors.videoTileVoteBorder,
    },
    noPill: {
      backgroundColor: colors.videoTileStatusBg,
      borderColor: colors.videoTileStatusBorder,
    },
    yesText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.onDanger,
    },
    noText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    disabled: {
      opacity: 0.52,
    },
  });