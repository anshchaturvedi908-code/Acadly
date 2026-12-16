import { VideoTrack } from '@livekit/react-native';
import { Track } from 'livekit-client';
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { isHttpsUrl } from '@shared/security';
import {
  PressableScale,
  radii,
  spacing,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import type { ParticipantMediaState } from '../hooks/useGroupStudyRoom';

interface ParticipantTileProps {
  item: ParticipantMediaState;
  audioOnlyMode: boolean;
  tileHeight?: number;
  onRequestVoteRemove?: (targetKey: string, displayName: string) => void;
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? 'L';
  const second = parts[1]?.[0] ?? '';
  return `${first}${second}`.toUpperCase();
}

/** Deterministic warm tonal monogram palette based on display name. */
function isWarmAccentMonogram(displayName: string): boolean {
  let hash = 0;
  for (let i = 0; i < displayName.length; i += 1) {
    hash = (hash * 31 + displayName.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 2 === 1;
}

function MicStatusGlyph({
  enabled,
  activeColor,
  mutedColor,
}: {
  enabled: boolean;
  activeColor: string;
  mutedColor: string;
}) {
  const tint = enabled ? activeColor : mutedColor;
  return (
    <View style={glyphStyles.box} accessibilityElementsHidden>
      <View style={[glyphStyles.micHead, { borderColor: tint }]} />
      <View style={[glyphStyles.micStand, { backgroundColor: tint }]} />
      {!enabled ? (
        <View style={[glyphStyles.slash, { backgroundColor: mutedColor }]} />
      ) : null}
    </View>
  );
}

function CameraStatusGlyph({
  enabled,
  activeColor,
  mutedColor,
}: {
  enabled: boolean;
  activeColor: string;
  mutedColor: string;
}) {
  const tint = enabled ? activeColor : mutedColor;
  return (
    <View style={glyphStyles.box} accessibilityElementsHidden>
      <View style={[glyphStyles.camBody, { borderColor: tint }]} />
      <View
        style={[
          glyphStyles.camLens,
          { backgroundColor: enabled ? activeColor : 'transparent' },
        ]}
      />
      {!enabled ? (
        <View style={[glyphStyles.slash, { backgroundColor: mutedColor }]} />
      ) : null}
    </View>
  );
}

const glyphStyles = StyleSheet.create({
  box: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micHead: {
    width: 6,
    height: 8,
    borderRadius: 3,
    borderWidth: 1.5,
  },
  micStand: {
    width: 6,
    height: 1.5,
    marginTop: 1.5,
    borderRadius: 1,
  },
  camBody: {
    width: 11,
    height: 8,
    borderRadius: 2,
    borderWidth: 1.5,
  },
  camLens: {
    position: 'absolute',
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
  slash: {
    position: 'absolute',
    width: 14,
    height: 1.5,
    borderRadius: 1,
    transform: [{ rotate: '-45deg' }],
  },
});

export const ParticipantTile = React.memo(function ParticipantTile({
  item,
  audioOnlyMode,
  tileHeight,
  onRequestVoteRemove,
}: ParticipantTileProps) {
  const { colors } = useTheme();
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
  const warmTone = isWarmAccentMonogram(item.displayName);

  const statusText =
    audioOnlyMode && !item.isLocal
      ? 'Audio only'
      : item.isVideoPaused && item.isCameraEnabled
        ? 'Video paused'
        : null;

  return (
    <View
      style={[
        styles.tile,
        tileHeight ? { height: tileHeight } : styles.defaultTileHeight,
        item.isSpeaking && styles.tileSpeaking,
      ]}
    >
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
          <View
            style={[
              styles.avatarHalo,
              item.isSpeaking && styles.avatarHaloSpeaking,
            ]}
          >
            {safeAvatarUrl ? (
              <Image
                source={{ uri: safeAvatarUrl }}
                style={styles.avatarImage}
                onError={() => setAvatarFailed(true)}
                accessibilityLabel={`${item.displayName} avatar`}
              />
            ) : (
              <View
                style={[
                  styles.avatarFallback,
                  warmTone ? styles.monogramAmber : styles.monogramSage,
                ]}
              >
                <Text
                  style={[
                    styles.avatarInitials,
                    warmTone
                      ? styles.monogramAmberText
                      : styles.monogramSageText,
                  ]}
                >
                  {getInitials(item.displayName)}
                </Text>
              </View>
            )}
          </View>
          {statusText ? (
            <View style={styles.pausedBadge}>
              <Text style={styles.pausedLabel}>{statusText}</Text>
            </View>
          ) : null}
        </View>
      )}

      {/* Top-Left Desk Status Tag */}
      <View
        style={[
          styles.deskStatusTag,
          item.isSpeaking && styles.deskStatusTagSpeaking,
        ]}
      >
        <View
          style={[
            styles.statusDot,
            item.isSpeaking
              ? styles.statusDotSpeaking
              : styles.statusDotFocusing,
          ]}
        />
        <Text
          style={[
            styles.statusTagText,
            item.isSpeaking && styles.statusTagTextSpeaking,
          ]}
        >
          {item.isSpeaking ? 'Speaking' : 'Focusing'}
        </Text>
      </View>

      {/* Top-Right Discreet Vote Pill */}
      {!item.isLocal && onRequestVoteRemove ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Vote to remove ${item.displayName}`}
          hitSlop={8}
          onPress={() => onRequestVoteRemove(item.key, item.displayName)}
          scaleTo={0.94}
          style={styles.votePill}
        >
          <Text style={styles.voteButtonText}>Vote</Text>
        </PressableScale>
      ) : null}

      {/* Bottom Name & Media Capsule */}
      <View style={styles.overlayBottom}>
        <View style={styles.namePill}>
          <Text
            style={styles.nameText}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {item.isLocal ? `${item.displayName} (You)` : item.displayName}
          </Text>
          <View style={styles.statusIconsRow}>
            <MicStatusGlyph
              enabled={item.isMicEnabled}
              activeColor={colors.timerCardAccent}
              mutedColor={colors.videoTileAlertText}
            />
            <CameraStatusGlyph
              enabled={item.isCameraEnabled && !audioOnlyMode}
              activeColor={colors.onPrimary}
              mutedColor={colors.videoTilePaused}
            />
          </View>
        </View>
      </View>
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    tile: {
      flex: 1,
      minHeight: 148,
      backgroundColor: colors.videoTile,
      borderRadius: radii.lg,
      overflow: 'hidden',
      borderWidth: 1.5,
      borderColor: colors.videoTileBorder,
    },
    defaultTileHeight: {
      minHeight: 196,
    },
    tileSpeaking: {
      borderColor: colors.videoTileSpeaking,
      borderWidth: 2,
    },
    videoSurface: {
      ...StyleSheet.absoluteFillObject,
    },
    avatarContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.md,
      gap: spacing.sm,
    },
    avatarHalo: {
      padding: 4,
      borderRadius: 42,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    avatarHaloSpeaking: {
      borderColor: colors.videoTileSageBorder,
      backgroundColor: colors.videoTileSageBg,
    },
    avatarImage: {
      width: 68,
      height: 68,
      borderRadius: 34,
      backgroundColor: colors.videoTileAvatarBg,
      borderWidth: 1.5,
      borderColor: colors.videoTileStatusBorder,
    },
    avatarFallback: {
      width: 68,
      height: 68,
      borderRadius: 34,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    monogramSage: {
      backgroundColor: colors.videoTileSageBg,
      borderColor: colors.videoTileSageBorder,
    },
    monogramAmber: {
      backgroundColor: colors.videoTileWarmBg,
      borderColor: colors.videoTileWarmBorder,
    },
    avatarInitials: {
      fontSize: 22,
      fontWeight: '700',
    },
    monogramSageText: {
      color: colors.timerCardAccent,
    },
    monogramAmberText: {
      color: colors.videoTileAccentWarm,
    },
    pausedBadge: {
      backgroundColor: colors.videoTileStatusBg,
      borderRadius: radii.pill,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    pausedLabel: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.videoTilePaused,
    },
    deskStatusTag: {
      position: 'absolute',
      top: spacing.sm,
      left: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.videoTileOverlay,
      borderRadius: radii.pill,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
    },
    deskStatusTagSpeaking: {
      backgroundColor: colors.videoTileOverlay,
      borderColor: colors.videoTileSageBorder,
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusDotFocusing: {
      backgroundColor: colors.videoTilePaused,
    },
    statusDotSpeaking: {
      backgroundColor: colors.timerCardAccent,
    },
    statusTagText: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.videoTilePaused,
    },
    statusTagTextSpeaking: {
      color: colors.timerCardAccent,
      fontWeight: '700',
    },
    votePill: {
      position: 'absolute',
      top: spacing.sm,
      right: spacing.sm,
      minHeight: 26,
      minWidth: 44,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.videoTileOverlay,
      borderWidth: 1,
      borderColor: colors.videoTileVoteBorder,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.pill,
    },
    voteButtonText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.videoTileAlertText,
    },
    overlayBottom: {
      position: 'absolute',
      left: spacing.sm,
      right: spacing.sm,
      bottom: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
    },
    namePill: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.videoTileOverlay,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radii.pill,
      gap: spacing.sm,
    },
    nameText: {
      flexShrink: 1,
      ...typography.caption,
      fontWeight: '600',
      color: colors.onPrimary,
    },
    statusIconsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
  });