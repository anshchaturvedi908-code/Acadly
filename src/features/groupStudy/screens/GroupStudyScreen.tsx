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
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  core: {
    width: 12,
    height: 12,
    borderRadius: 6,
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
  const isFull = room.memberCount >= room.max_participants;
  return (
    <View style={styles.row}>
      <View style={styles.rowMeta}>
        <Text style={styles.rowTitle} numberOfLines={1} ellipsizeMode="tail">
          {room.title}
        </Text>
        <Text
          style={[styles.rowSubtitle, tabularNums]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          Hosted by {room.hostDisplayName} · {room.memberCount}/
          {room.max_participants} studying
        </Text>
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Join ${room.title}`}
        disabled={isFull || disabled}
        onPress={() => onJoin(room.id)}
        scaleTo={0.96}
        style={[styles.joinPill, (isFull || disabled) && styles.disabled]}
      >
        <Text style={styles.joinPillText}>{isFull ? 'Full' : 'Join'}</Text>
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
    <View style={styles.row}>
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
        <View style={styles.headerBlock}>
          <View style={styles.titleRow}>
            <Text style={styles.title} accessibilityRole="header">
              Study Lounge
            </Text>
            {myNiche ? (
              <View style={styles.nicheHeaderPill}>
                <Text style={styles.nicheHeaderText}>{myNiche}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.subtitle}>
            Quiet focus tables (up to 6 peers) with audio, video, and ephemeral
            study chat.
          </Text>
        </View>

        {actionError || matchmaking.error ? (
          <StatusBanner
            message={actionError ?? matchmaking.error ?? ''}
            tone="error"
          />
        ) : null}

        {matchmaking.latestOpenRoomAlert ? (
          <View
            accessibilityRole="alert"
            style={styles.openRoomAlertCard}
          >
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

        {/* Matchmaking Card */}
        <View style={styles.card}>
          {matchmaking.status === 'waiting' ? (
            <View style={styles.queueContainer}>
              <View style={styles.queuePulseHeader}>
                <ConcentricQueuePulse color={styles.pulseTint.color} />
                <View style={styles.queueMeta}>
                  <View style={styles.queueTopBadges}>
                    <View style={styles.queueNicheBadge}>
                      <Text style={styles.queueNicheText}>
                        {myNiche ?? 'Study'} Track
                      </Text>
                    </View>
                    <Text style={styles.queueLiveLabel}>Opening</Text>
                  </View>
                  <Text style={[styles.queueCounter, tabularNums]}>
                    Preparing your {myNiche ?? 'study'} table
                  </Text>
                </View>
              </View>

              <Text style={styles.queueHint}>
                Connecting you into an active open room or starting a fresh
                table right now.
              </Text>

              <Button
                label="Cancel"
                variant="ghost"
                loading={matchmaking.isCancelling}
                disabled={isOffline}
                onPress={matchmaking.cancelMatchmaking}
              />
            </View>
          ) : matchmaking.status === 'matched' ? (
            <View style={styles.matchedContainer}>
              <ConcentricQueuePulse color={styles.matchedTint.color} />
              <Text style={styles.matchedTitle}>Room Ready</Text>
              <Text style={styles.matchedSubtitle}>
                Joining your {myNiche ?? 'study'} table now...
              </Text>
              {matchmaking.matchedRoomId ? (
                <Button
                  label="Enter Study Room"
                  onPress={() =>
                    navigation.navigate('GroupStudyRoom', {
                      roomId: matchmaking.matchedRoomId!,
                    })
                  }
                />
              ) : null}
            </View>
          ) : (
            <View style={styles.idleQueueContainer}>
              <View style={styles.cardHeaderLine}>
                <Text style={styles.cardTitle}>Niche Matchmaking</Text>
                <Text style={styles.capBadge}>Up to 6 Peers</Text>
              </View>
              <Text style={styles.cardDescription}>
                Join an active open table in {myNiche ?? 'your track'} right
                away, or open a new room that other peers can join live.
              </Text>
              <Button
                label={
                  isOffline
                    ? 'Offline · Reconnect to Match'
                    : matchmaking.isStarting
                      ? 'Opening Room...'
                      : `Find ${myNiche ?? 'Study'} Group`
                }
                loading={matchmaking.isStarting}
                disabled={!myNiche || isOffline}
                onPress={matchmaking.startMatchmaking}
              />
            </View>
          )}
        </View>

        {/* Open Rooms Card */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.cardTitle}>Open Tables</Text>
            <Button
              label="Refresh"
              variant="ghost"
              disabled={isOffline}
              onPress={() => void refetchRooms()}
              style={styles.refreshBtn}
            />
          </View>

          {isRoomsLoading ? (
            <View style={styles.skeletonStack}>
              <SkeletonBox width="100%" height={48} borderRadius={radii.md} />
              <SkeletonBox width="88%" height={48} borderRadius={radii.md} />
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
              <Text style={styles.emptyTitle}>No open {myNiche ?? ''} tables</Text>
              <Text style={styles.emptySubtitle}>
                Join the matchmaking queue above to open a new study room.
              </Text>
            </View>
          ) : (
            openRooms.map((room) => (
              <OpenRoomRow
                key={room.id}
                room={room}
                disabled={joinOpenRoom.isPending || isOffline}
                onJoin={(id) => void handleJoinRoom(id)}
              />
            ))
          )}
        </View>

        {/* Peers List Header */}
        <View
          style={[
            styles.card,
            peers.length > 0 ? styles.peerListCardHeader : undefined,
          ]}
        >
          <View style={styles.sectionHeader}>
            <Text style={styles.cardTitle}>Peers in {myNiche ?? 'Track'}</Text>
            {!isPeersLoading && !isPeersError ? (
              <Text style={[styles.peerCountLabel, tabularNums]}>
                {peers.length}
              </Text>
            ) : null}
          </View>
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
              <Text style={styles.emptyTitle}>Quiet studio right now</Text>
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
    pulseTint: {
      color: colors.primaryText,
    },
    matchedTint: {
      color: colors.successText,
    },
    headerBlock: {
      marginBottom: spacing.xl,
      gap: spacing.xs,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    title: {
      ...typography.title,
      fontSize: 26,
      color: colors.text,
    },
    nicheHeaderPill: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    nicheHeaderText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.primaryText,
    },
    subtitle: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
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
      backgroundColor: colors.primary,
    },
    openRoomAlertEyebrow: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primaryText,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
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
      minHeight: 48,
    },
    card: {
      ...hairline.card(colors),
      padding: spacing.lg,
      marginBottom: spacing.lg,
    },
    cardHeaderLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xs,
    },
    capBadge: {
      ...typography.caption,
      color: colors.textSecondary,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radii.pill,
      overflow: 'hidden',
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    refreshBtn: {
      minHeight: 44,
      paddingVertical: 4,
      paddingHorizontal: spacing.sm,
    },
    cardTitle: {
      ...typography.heading,
      fontSize: 17,
      color: colors.text,
    },
    cardDescription: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: spacing.md,
    },
    idleQueueContainer: {
      gap: spacing.xs,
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
      gap: spacing.xs,
    },
    queueTopBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    queueNicheBadge: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    queueNicheText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.primaryText,
    },
    queueLiveLabel: {
      ...typography.caption,
      color: colors.primaryText,
    },
    queueCounter: {
      ...typography.heading,
      fontSize: 18,
      color: colors.text,
    },
    queueHint: {
      ...typography.caption,
      color: colors.textSecondary,
      lineHeight: 18,
      fontWeight: '400',
    },
    matchedContainer: {
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    matchedTitle: {
      ...typography.heading,
      color: colors.text,
    },
    matchedSubtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
      marginBottom: spacing.xs,
    },
    skeletonStack: {
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    emptyBox: {
      alignItems: 'center',
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing.md,
      borderRadius: radii.md,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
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
      gap: spacing.sm,
    },
    errorText: {
      ...typography.caption,
      color: colors.dangerText,
    },
    row: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.sm,
    },
    rowMeta: {
      flex: 1,
      gap: 2,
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
    joinPill: {
      minHeight: 44,
      minWidth: 68,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    joinPillText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.primaryText,
    },
    disabled: {
      opacity: 0.5,
    },
    peerCountLabel: {
      ...typography.caption,
      color: colors.textMuted,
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
      padding: spacing.xl,
      paddingBottom: spacing.xxl,
    },
    peerListCardHeader: {
      marginBottom: 0,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderBottomWidth: 0,
      paddingBottom: spacing.xs,
    },
    peerListCardItem: {
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.lg,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: colors.border,
    },
    peerListCardLast: {
      paddingBottom: spacing.lg,
      borderBottomWidth: 1,
      borderBottomLeftRadius: radii.lg,
      borderBottomRightRadius: radii.lg,
    },
  });
