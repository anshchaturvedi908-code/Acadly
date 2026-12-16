import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useAuth,
  useMyProfile,
  usePublicProfilesByNiche,
} from '@features/auth';
import { type PublicProfile, useIsOffline } from '@shared/api';
import { isHttpsUrl, redactErrorForUser } from '@shared/security';
import {
  Button,
  hairline,
  PressableScale,
  radii,
  Screen,
  SkeletonBox,
  spacing,
  StatusBanner,
  tabularNums,
  type ThemeColors,
  typography,
  useTheme,
  useThemeStyles,
} from '@shared/ui';

import {
  useJoinOpenRoom,
  useMatchmaking,
  useOpenRoomsByNiche,
} from '../hooks/useMatchmaking';
import type { OpenStudyRoomListItem } from '../types';
import type { GroupStudyStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<GroupStudyStackParamList, 'GroupStudyLobby'>;

function ConcentricQueuePulse({ color }: { color: string }) {
  const pulseA = useRef(new Animated.Value(0)).current;
  const pulseB = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const createWave = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: 2100,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      );

    const waveA = createWave(pulseA, 0);
    const waveB = createWave(pulseB, 1050);
    waveA.start();
    waveB.start();

    return () => {
      waveA.stop();
      waveB.stop();
    };
  }, [pulseA, pulseB]);

  const ringAStyle = {
    opacity: pulseA.interpolate({
      inputRange: [0, 0.7, 1],
      outputRange: [0.55, 0.2, 0],
    }),
    transform: [
      {
        scale: pulseA.interpolate({
          inputRange: [0, 1],
          outputRange: [0.45, 1.45],
        }),
      },
    ],
  };

  const ringBStyle = {
    opacity: pulseB.interpolate({
      inputRange: [0, 0.7, 1],
      outputRange: [0.55, 0.2, 0],
    }),
    transform: [
      {
        scale: pulseB.interpolate({
          inputRange: [0, 1],
          outputRange: [0.45, 1.45],
        }),
      },
    ],
  };

  return (
    <View style={pulseStyles.container} accessibilityElementsHidden>
      <Animated.View
        style={[pulseStyles.ring, { borderColor: color }, ringAStyle]}
      />
      <Animated.View
        style={[pulseStyles.ring, { borderColor: color }, ringBStyle]}
      />
      <View style={[pulseStyles.core, { backgroundColor: color }]} />
    </View>
  );
}

const pulseStyles = StyleSheet.create({
  container: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
  },
  core: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
  },
});

const OpenRoomRow = React.memo(function OpenRoomRow({
  room,
  disabled,
  onJoin,
}: {
  room: OpenStudyRoomListItem;
  disabled: boolean;
  onJoin: (roomId: string) => void;
}) {
  const styles = useThemeStyles(createStyles);
  const maxSeats = Math.max(1, Math.min(8, room.max_participants));
  const isFull = room.memberCount >= room.max_participants;

  return (
    <View style={styles.roomRow}>
      <View
        style={[
          styles.roomAccentBar,
          isFull ? styles.roomAccentBarFull : styles.roomAccentBarOpen,
        ]}
      />

      <View style={styles.rowMeta}>
        <Text style={styles.rowTitle} numberOfLines={1} ellipsizeMode="tail">
          {room.title}
        </Text>
        <Text
          style={[styles.rowSubtitle, tabularNums]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          Host: {room.hostDisplayName} · {room.memberCount}/
          {room.max_participants} desks
        </Text>

        {/* YPT-style desk occupancy bar */}
        <View style={styles.seatPipsRow} accessibilityElementsHidden>
          {Array.from({ length: maxSeats }, (_, idx) => {
            const occupied = idx < room.memberCount;
            return (
              <View
                key={idx}
                style={[
                  styles.seatPip,
                  occupied &&
                    (isFull ? styles.seatPipFull : styles.seatPipActive),
                ]}
              />
            );
          })}
        </View>
      </View>

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Join ${room.title}`}
        disabled={isFull || disabled}
        onPress={() => onJoin(room.id)}
        scaleTo={0.96}
        style={[
          styles.joinPill,
          isFull && styles.joinPillFull,
          (isFull || disabled) && styles.disabled,
        ]}
      >
        <Text
          style={[styles.joinPillText, isFull && styles.joinPillTextFull]}
        >
          {isFull ? 'Full' : 'Join'}
        </Text>
      </PressableScale>
    </View>
  );
});

const PeerRow = React.memo(function PeerRow({ peer }: { peer: PublicProfile }) {
  const styles = useThemeStyles(createStyles);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [peer.avatar_url]);

  const safeAvatar =
    !avatarFailed && isHttpsUrl(peer.avatar_url) ? peer.avatar_url : null;

  return (
    <View style={styles.peerRow}>
      <View style={styles.peerIdentity}>
        {safeAvatar ? (
          <Image
            source={{ uri: safeAvatar }}
            style={styles.peerAvatar}
            onError={() => setAvatarFailed(true)}
            accessibilityLabel={`${peer.display_name} avatar`}
          />
        ) : (
          <View style={styles.peerAvatarFallback}>
            <Text style={styles.peerAvatarText}>
              {peer.display_name.slice(0, 1).toUpperCase()}
            </Text>
          </View>
        )}
        <Text style={styles.rowTitle} numberOfLines={1} ellipsizeMode="tail">
          {peer.display_name}
        </Text>
      </View>
      <View style={styles.peerBadge}>
        <Text style={styles.peerBadgeText}>{peer.study_niche}</Text>
      </View>
    </View>
  );
});

export function GroupStudyScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const { userId } = useAuth();
  const isOffline = useIsOffline();
  const { data: myProfile } = useMyProfile(userId);
  const myNiche = myProfile?.study_niche;

  const [actionError, setActionError] = useState<string | null>(null);

  const handleMatched = useCallback(
    (roomId: string) => {
      navigation.navigate('GroupStudyRoom', { roomId });
    },
    [navigation],
  );

  const matchmaking = useMatchmaking(userId, myNiche, handleMatched);
  const {
    data: openRooms = [],
    isLoading: isRoomsLoading,
    isError: isRoomsError,
    refetch: refetchRooms,
  } = useOpenRoomsByNiche(myNiche);
  const joinOpenRoom = useJoinOpenRoom(userId, myNiche);

  const { dismissOpenRoomAlert, syncQueueState } = matchmaking;

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      void refetchRooms();
      syncQueueState();
    });
    return unsubscribe;
  }, [navigation, refetchRooms, syncQueueState]);

  const {
    data: peersPages,
    isLoading: isPeersLoading,
    isError: isPeersError,
    refetch: refetchPeers,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = usePublicProfilesByNiche(myNiche ?? undefined);

  const peers = useMemo(
    () =>
      (peersPages?.pages.flatMap((page) => page.items) ?? []).filter(
        (p) => p.id !== userId,
      ),
    [peersPages, userId],
  );

  const activeStudyingCount = useMemo(
    () => openRooms.reduce((sum, room) => sum + room.memberCount, 0),
    [openRooms],
  );

  const handleJoinRoom = useCallback(
    async (roomId: string) => {
      if (joinOpenRoom.isPending || isOffline) {
        return;
      }
      setActionError(null);
      dismissOpenRoomAlert();
      try {
        await joinOpenRoom.mutateAsync(roomId);
        navigation.navigate('GroupStudyRoom', { roomId });
      } catch (err) {
        setActionError(redactErrorForUser(err));
      }
    },
    [dismissOpenRoomAlert, isOffline, joinOpenRoom, navigation],
  );

  const renderPeerItem = useCallback(
    ({ item, index }: { item: PublicProfile; index: number }) => (
      <View
        style={[
          styles.peerListCardItem,
          index === peers.length - 1 && !hasNextPage && styles.peerListCardLast,
        ]}
      >
        <PeerRow peer={item} />
      </View>
    ),
    [
      hasNextPage,
      peers.length,
      styles.peerListCardItem,
      styles.peerListCardLast,
    ],
  );

  const listHeader = useMemo(
    () => (
      <View>
        {/* Obsidian Live Study Lounge Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroTrackPill}>
              <View style={styles.heroLiveDot} />
              <Text
                style={styles.heroTrackText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {myNiche ?? 'Study Track'}
              </Text>
            </View>
            <View style={styles.heroCapPill}>
              <Text style={styles.heroCapText}>Max 6 / Table</Text>
            </View>
          </View>

          <View style={styles.heroCopyBlock}>
            <Text style={styles.heroTitle} accessibilityRole="header">
              Study Lounge
            </Text>
            <Text style={styles.heroSubtitle}>
              Quiet accountability tables with live desks, audio-only mode, and
              ephemeral study chat.
            </Text>
          </View>

          {/* 3-Column Bento Telemetry */}
          <View style={styles.heroBentoRow}>
            <View style={styles.heroBentoItem}>
              <Text style={styles.heroBentoLabel}>Open Tables</Text>
              <Text style={[styles.heroBentoValue, tabularNums]}>
                {openRooms.length}
              </Text>
            </View>
            <View style={styles.heroBentoDivider} />
            <View style={styles.heroBentoItem}>
              <Text style={styles.heroBentoLabel}>Studying Now</Text>
              <Text style={[styles.heroBentoAccent, tabularNums]}>
                {activeStudyingCount}
              </Text>
            </View>
            <View style={styles.heroBentoDivider} />
            <View style={styles.heroBentoItem}>
              <Text style={styles.heroBentoLabel}>Track Peers</Text>
              <Text style={[styles.heroBentoValue, tabularNums]}>
                {peers.length}
              </Text>
            </View>
          </View>

          {/* Integrated Matchmaking Stage */}
          <View style={styles.heroActionStage}>
            {matchmaking.status === 'waiting' ? (
              <View style={styles.queueContainer}>
                <View style={styles.queuePulseHeader}>
                  <ConcentricQueuePulse color={colors.timerCardAccent} />
                  <View style={styles.queueMeta}>
                    <View style={styles.queueTopBadges}>
                      <Text style={styles.queueLiveLabel}>MATCHING LIVE</Text>
                    </View>
                    <Text style={[styles.queueCounter, tabularNums]}>
                      Preparing your {myNiche ?? 'study'} table
                    </Text>
                  </View>
                </View>

                <Text style={styles.queueHint}>
                  Joining an active open room or opening a fresh table for peers
                  to join.
                </Text>

                <Button
                  label="Cancel Matchmaking"
                  variant="secondary"
                  loading={matchmaking.isCancelling}
                  disabled={isOffline}
                  onPress={matchmaking.cancelMatchmaking}
                />
              </View>
            ) : matchmaking.status === 'matched' ? (
              <View style={styles.matchedContainer}>
                <ConcentricQueuePulse color={colors.successText} />
                <Text style={styles.matchedTitle}>Study Table Ready</Text>
                <Text style={styles.matchedSubtitle}>
                  Connecting you to your {myNiche ?? 'study'} room...
                </Text>
                {matchmaking.matchedRoomId ? (
                  <Button
                    label="Enter Study Room"
                    onPress={() =>
                      navigation.navigate('GroupStudyRoom', {
                        roomId: matchmaking.matchedRoomId!,
                      })
                    }
                    style={styles.fullWidthBtn}
                  />
                ) : null}
              </View>
            ) : (
              <Button
                label={
                  isOffline
                    ? 'Offline · Reconnect to Match'
                    : matchmaking.isStarting
                      ? 'Opening Study Table...'
                      : `Join or Open ${myNiche ?? 'Study'} Table`
                }
                loading={matchmaking.isStarting}
                disabled={!myNiche || isOffline}
                onPress={matchmaking.startMatchmaking}
              />
            )}
          </View>
        </View>

        {actionError || matchmaking.error ? (
          <StatusBanner
            message={actionError ?? matchmaking.error ?? ''}
            tone="error"
          />
        ) : null}

        {matchmaking.latestOpenRoomAlert ? (
          <View accessibilityRole="alert" style={styles.openRoomAlertCard}>
            <View style={styles.openRoomAlertTop}>
              <View style={styles.openRoomAlertCopy}>
                <View style={styles.openRoomAlertBadgeRow}>
                  <View style={styles.openRoomAlertDot} />
                  <Text style={styles.openRoomAlertEyebrow}>
                    New Open Table
                  </Text>
                </View>
                <Text style={styles.openRoomAlertTitle} numberOfLines={2}>
                  {matchmaking.latestOpenRoomAlert.hostDisplayName} opened a{' '}
                  {matchmaking.latestOpenRoomAlert.studyNiche} study table
                </Text>
                <Text style={[styles.openRoomAlertMeta, tabularNums]}>
                  {matchmaking.latestOpenRoomAlert.memberCount}/
                  {matchmaking.latestOpenRoomAlert.maxParticipants} studying
                </Text>
              </View>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Dismiss new study table notification"
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                onPress={dismissOpenRoomAlert}
                scaleTo={0.94}
                style={styles.alertDismissBtn}
              >
                <View style={styles.closeGlyph} accessibilityElementsHidden>
                  <View style={[styles.closeBar, styles.closeBarA]} />
                  <View style={[styles.closeBar, styles.closeBarB]} />
                </View>
              </PressableScale>
            </View>
            <Button
              label="Join Now"
              disabled={joinOpenRoom.isPending || isOffline}
              loading={joinOpenRoom.isPending}
              onPress={() => {
                const targetRoomId = matchmaking.latestOpenRoomAlert?.roomId;
                if (targetRoomId) {
                  void handleJoinRoom(targetRoomId);
                }
              }}
              style={styles.alertJoinBtn}
            />
          </View>
        ) : null}

        {/* Open Tables Section */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionEyebrow}>LIVE STUDY TABLES</Text>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Refresh open tables"
            disabled={isOffline}
            onPress={() => void refetchRooms()}
            scaleTo={0.95}
            style={[styles.refreshChip, isOffline && styles.disabled]}
          >
            <Text style={styles.refreshChipText}>Refresh</Text>
          </PressableScale>
        </View>

        <View style={styles.card}>
          {isRoomsLoading ? (
            <View style={styles.skeletonStack}>
              <SkeletonBox width="100%" height={56} borderRadius={radii.md} />
              <SkeletonBox width="90%" height={56} borderRadius={radii.md} />
            </View>
          ) : isRoomsError ? (
            <View style={styles.errorState}>
              <Text style={styles.errorText}>Unable to load active rooms.</Text>
              <Button
                label="Retry Rooms"
                variant="secondary"
                onPress={() => void refetchRooms()}
              />
            </View>
          ) : openRooms.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={styles.emptyDot} />
              <Text style={styles.emptyTitle}>
                No open {myNiche ?? ''} tables yet
              </Text>
              <Text style={styles.emptySubtitle}>
                Tap the button above to start a table — peers in your track will
                be notified live.
              </Text>
            </View>
          ) : (
            openRooms.map((room, index) => (
              <View key={room.id}>
                {index > 0 ? <View style={styles.rowDivider} /> : null}
                <OpenRoomRow
                  room={room}
                  disabled={joinOpenRoom.isPending || isOffline}
                  onJoin={(id) => void handleJoinRoom(id)}
                />
              </View>
            ))
          )}
        </View>

        {/* Peers Section Header */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionEyebrow}>
            PEERS IN {myNiche ? myNiche.toUpperCase() : 'TRACK'}
          </Text>
          {!isPeersLoading && !isPeersError ? (
            <Text style={[styles.peerCountLabel, tabularNums]}>
              {peers.length} members
            </Text>
          ) : null}
        </View>

        <View
          style={[
            styles.card,
            peers.length > 0 ? styles.peerListCardHeader : undefined,
          ]}
        >
          {isPeersLoading ? (
            <View style={styles.skeletonStack}>
              <SkeletonBox width="100%" height={44} borderRadius={radii.md} />
              <SkeletonBox width="92%" height={44} borderRadius={radii.md} />
            </View>
          ) : isPeersError ? (
            <View style={styles.errorState}>
              <Text style={styles.errorText}>Unable to load peers.</Text>
              <Button
                label="Retry Peers"
                variant="secondary"
                onPress={() => void refetchPeers()}
              />
            </View>
          ) : peers.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={styles.emptyDot} />
              <Text style={styles.emptyTitle}>Quiet lounge right now</Text>
              <Text style={styles.emptySubtitle}>
                Other learners in this niche will appear here as they join.
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    ),
    [
      actionError,
      activeStudyingCount,
      colors.successText,
      colors.timerCardAccent,
      dismissOpenRoomAlert,
      handleJoinRoom,
      isOffline,
      isPeersError,
      isPeersLoading,
      isRoomsError,
      isRoomsLoading,
      joinOpenRoom.isPending,
      matchmaking.cancelMatchmaking,
      matchmaking.error,
      matchmaking.isCancelling,
      matchmaking.isStarting,
      matchmaking.latestOpenRoomAlert,
      matchmaking.matchedRoomId,
      matchmaking.startMatchmaking,
      matchmaking.status,
      myNiche,
      navigation,
      openRooms,
      peers.length,
      refetchPeers,
      refetchRooms,
      styles,
    ],
  );

  const listFooter = useMemo(() => {
    if (peers.length === 0 || !hasNextPage) {
      return null;
    }
    return (
      <View style={[styles.peerListCardItem, styles.peerListCardLast]}>
        <Button
          label="Load More Peers"
          variant="secondary"
          loading={isFetchingNextPage}
          disabled={isOffline}
          onPress={() => void fetchNextPage()}
          style={styles.loadMoreButton}
        />
      </View>
    );
  }, [
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isOffline,
    peers.length,
    styles,
  ]);

  return (
    <Screen scrollable={false} style={styles.listScreen}>
      <FlatList
        data={isPeersLoading || isPeersError ? [] : peers}
        keyExtractor={(item) => item.id}
        renderItem={renderPeerItem}
        ListHeaderComponent={listHeader}
        ListFooterComponent={listFooter}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    heroCard: {
      backgroundColor: colors.timerCard,
      borderWidth: 1,
      borderColor: colors.timerCardBorder,
      borderRadius: 22,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      gap: spacing.md,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    heroTrackPill: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: colors.videoTileStatusBg,
      borderWidth: 1,
      borderColor: colors.videoTileStatusBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
    },
    heroLiveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.timerCardAccent,
    },
    heroTrackText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '600',
      color: colors.timerCardText,
    },
    heroCapPill: {
      backgroundColor: colors.videoTileSageBg,
      borderWidth: 1,
      borderColor: colors.videoTileSageBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    heroCapText: {
      fontSize: 11,
      lineHeight: 15,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroCopyBlock: {
      gap: 4,
    },
    heroTitle: {
      ...typography.title,
      fontSize: 24,
      color: colors.timerCardText,
    },
    heroSubtitle: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.timerCardLabel,
    },
    heroBentoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.timerCardBorder,
      paddingVertical: spacing.md,
    },
    heroBentoItem: {
      flex: 1,
      alignItems: 'center',
      gap: 2,
    },
    heroBentoDivider: {
      width: 1,
      height: 26,
      backgroundColor: colors.timerCardBorder,
    },
    heroBentoLabel: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '500',
      color: colors.timerCardLabel,
    },
    heroBentoValue: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    heroBentoAccent: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '700',
      color: colors.timerCardAccent,
    },
    heroActionStage: {
      gap: spacing.sm,
    },
    queueContainer: {
      gap: spacing.md,
    },
    queuePulseHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    queueMeta: {
      flex: 1,
      gap: 3,
    },
    queueTopBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    queueLiveLabel: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.timerCardAccent,
    },
    queueCounter: {
      fontSize: 16,
      lineHeight: 21,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    queueHint: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.timerCardLabel,
    },
    matchedContainer: {
      alignItems: 'center',
      gap: spacing.xs,
      paddingVertical: spacing.xs,
    },
    matchedTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.timerCardText,
    },
    matchedSubtitle: {
      fontSize: 12,
      color: colors.timerCardLabel,
      marginBottom: spacing.xs,
    },
    fullWidthBtn: {
      width: '100%',
    },
    openRoomAlertCard: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderLeftWidth: 3,
      borderColor: colors.primaryBorder,
      borderLeftColor: colors.primary,
      borderRadius: radii.lg,
      padding: spacing.md,
      marginBottom: spacing.lg,
      gap: spacing.sm,
    },
    openRoomAlertTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    openRoomAlertCopy: {
      flex: 1,
      gap: 3,
    },
    openRoomAlertBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    openRoomAlertDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.primaryText,
    },
    openRoomAlertEyebrow: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primaryText,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    openRoomAlertTitle: {
      ...typography.subheading,
      fontSize: 15,
      color: colors.text,
    },
    openRoomAlertMeta: {
      ...typography.caption,
      color: colors.textSecondary,
    },
    alertDismissBtn: {
      minWidth: 44,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: -6,
      marginRight: -6,
    },
    closeGlyph: {
      width: 14,
      height: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeBar: {
      position: 'absolute',
      width: 12,
      height: 1.75,
      borderRadius: 1,
      backgroundColor: colors.primaryText,
    },
    closeBarA: {
      transform: [{ rotate: '45deg' }],
    },
    closeBarB: {
      transform: [{ rotate: '-45deg' }],
    },
    alertJoinBtn: {
      minHeight: 46,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    sectionEyebrow: {
      fontSize: 11,
      lineHeight: 15,
      fontWeight: '700',
      letterSpacing: 0.9,
      color: colors.textSecondary,
    },
    refreshChip: {
      minHeight: 32,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    refreshChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primaryText,
    },
    card: {
      ...hairline.card(colors),
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginBottom: spacing.lg,
    },
    rowDivider: {
      ...hairline.divider(colors),
    },
    skeletonStack: {
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    emptyBox: {
      alignItems: 'center',
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing.md,
      gap: spacing.xs,
    },
    emptyDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.textMuted,
      marginBottom: 2,
    },
    emptyTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    emptySubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      textAlign: 'center',
      fontWeight: '400',
    },
    errorState: {
      paddingVertical: spacing.sm,
      gap: spacing.sm,
    },
    errorText: {
      ...typography.caption,
      color: colors.dangerText,
    },
    roomRow: {
      minHeight: 68,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.md,
      gap: spacing.md,
    },
    roomAccentBar: {
      width: 3.5,
      height: 36,
      borderRadius: radii.pill,
    },
    roomAccentBarOpen: {
      backgroundColor: colors.primaryText,
    },
    roomAccentBarFull: {
      backgroundColor: colors.accent,
    },
    rowMeta: {
      flex: 1,
      gap: 3,
    },
    rowTitle: {
      ...typography.subheading,
      fontSize: 14,
      color: colors.text,
    },
    rowSubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    seatPipsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 4,
    },
    seatPip: {
      width: 16,
      height: 4,
      borderRadius: radii.pill,
      backgroundColor: colors.surfaceMuted,
    },
    seatPipActive: {
      backgroundColor: colors.primaryText,
    },
    seatPipFull: {
      backgroundColor: colors.accent,
    },
    joinPill: {
      minHeight: 40,
      minWidth: 68,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    joinPillFull: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    joinPillText: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primaryText,
    },
    joinPillTextFull: {
      color: colors.textMuted,
    },
    disabled: {
      opacity: 0.5,
    },
    peerCountLabel: {
      ...typography.caption,
      color: colors.textMuted,
    },
    peerRow: {
      minHeight: 54,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.sm,
    },
    peerIdentity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      flex: 1,
    },
    peerAvatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
    },
    peerAvatarFallback: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    peerAvatarText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    peerBadge: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.pill,
    },
    peerBadgeText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    loadMoreButton: {
      marginTop: spacing.md,
    },
    listScreen: {
      paddingHorizontal: 0,
      paddingVertical: 0,
    },
    listContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
    },
    peerListCardHeader: {
      marginBottom: 0,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderBottomWidth: 0,
      paddingVertical: 0,
      height: 0,
      overflow: 'hidden',
    },
    peerListCardItem: {
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.md,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: colors.border,
    },
    peerListCardLast: {
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomLeftRadius: radii.lg,
      borderBottomRightRadius: radii.lg,
    },
  });