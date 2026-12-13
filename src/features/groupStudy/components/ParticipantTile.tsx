import { VideoTrack } from '@livekit/react-native';
import { Track } from 'livekit-client';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { isHttpsUrl } from '@shared/security';
import { radii, spacing, type ThemeColors, useThemeStyles } from '@shared/ui';

import type { ParticipantMediaState } from '../hooks/useGroupStudyRoom';

interface ParticipantTileProps {
  item: ParticipantMediaState;
  audioOnlyMode: boolean;
  onRequestVoteRemove?: (targetKey: string, displayName: string) => void;
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? 'L';
  const second = parts[1]?.[0] ?? '';
  return `${first}${second}`.toUpperCase();
}

export const ParticipantTile = React.memo(function ParticipantTile({
  item,
  audioOnlyMode,
  onRequestVoteRemove,
}: ParticipantTileProps) {
  const styles = useThemeStyles(createStyles);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [item.avatarUrl]);

  const cameraPub = item.participant.getTrackPublication(Track.Source.Camera);
  const hasRenderableTrack = Boolean(cameraPub?.track);

  const showLiveVideo =
    hasRenderableTrack &&
    item.isCameraEnabled &&
    !item.isVideoPaused &&
    !audioOnlyMode;

  const safeAvatarUrl =
    !avatarFailed && isHttpsUrl(item.avatarUrl) ? item.avatarUrl : null;

  return (
    <View style={[styles.tile, item.isSpeaking && styles.tileSpeaking]}>
      {showLiveVideo && cameraPub ? (
        <VideoTrack
          trackRef={{
            participant: item.participant,
            publication: cameraPub,
            source: Track.Source.Camera,
          }}
          style={styles.videoSurface}
          objectFit="cover"
          mirror={item.isLocal}
        />
      ) : (
        <View style={styles.avatarContainer}>
          {safeAvatarUrl ? (
            <Image
              source={{ uri: safeAvatarUrl }}
              style={styles.avatarImage}
              onError={() => setAvatarFailed(true)}
              accessibilityLabel={`${item.displayName} avatar`}
            />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>
                {getInitials(item.displayName)}
              </Text>
            </View>
          )}
          {item.isVideoPaused && item.isCameraEnabled ? (
            <Text style={styles.pausedLabel}>
              {audioOnlyMode ? 'Audio-only mode' : 'Video paused'}
            </Text>
          ) : null}
        </View>
      )}

      <View style={styles.overlayBottom}>
        <View style={styles.namePill}>
          <Text style={styles.nameText} numberOfLines={1}>
            {item.isLocal ? `${item.displayName} (You)` : item.displayName}
          </Text>
          <Text style={styles.micBadge}>
            {item.isMicEnabled ? 'Mic On' : 'Muted'}
          </Text>
        </View>

        {!item.isLocal && onRequestVoteRemove ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Vote to remove ${item.displayName}`}
            hitSlop={8}
            onPress={() => onRequestVoteRemove(item.key, item.displayName)}
            style={({ pressed }) => [
              styles.voteButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.voteButtonText}>Vote</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    tile: {
      flex: 1,
      minHeight: 200,
      backgroundColor: colors.videoTile,
      borderRadius: radii.lg,
      overflow: 'hidden',
      borderWidth: 2,
      borderColor: colors.videoTileBorder,
      marginBottom: spacing.md,
    },
    tileSpeaking: {
      borderColor: colors.videoTileSpeaking,
    },
    videoSurface: {
      ...StyleSheet.absoluteFillObject,
    },
    avatarContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    avatarImage: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.videoTileAvatarBg,
    },
    avatarFallback: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarInitials: {
      fontSize: 24,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    pausedLabel: {
      marginTop: spacing.sm,
      fontSize: 12,
      color: colors.videoTilePaused,
    },
    overlayBottom: {
      position: 'absolute',
      left: spacing.sm,
      right: spacing.sm,
      bottom: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    namePill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.videoTileOverlay,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.sm,
      gap: spacing.sm,
    },
    nameText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.onPrimary,
    },
    micBadge: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.videoTileMic,
    },
    voteButton: {
      minHeight: 34,
      minWidth: 52,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.videoTileVoteBg,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.sm,
    },
    voteButtonText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.onDanger,
    },
    pressed: {
      opacity: 0.8,
    },
  });
