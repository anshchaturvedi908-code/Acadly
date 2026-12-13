import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import {
  useAuth,
  useMyProfile,
  usePublicProfilesByNiche,
} from '@features/auth';
import {
  type PublicProfile,
  type StudyRoomRow,
  useIsOffline,
} from '@shared/api';
import { isHttpsUrl, redactErrorForUser } from '@shared/security';
import {
  Button,
  radii,
  Screen,
  spacing,
  StatusBanner,
  type ThemeColors,
  useThemeStyles,
} from '@shared/ui';

import {
  useJoinOpenRoom,
  useMatchmaking,
  useOpenRoomsByNiche,
} from '../hooks/useMatchmaking';
import type { GroupStudyStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<GroupStudyStackParamList, 'GroupStudyLobby'>;

const OpenRoomRow = React.memo(function OpenRoomRow({
  room,
  disabled,
  onJoin,
}: {
  room: StudyRoomRow & { memberCount: number };
  disabled: boolean;
  onJoin: (roomId: string) => void;
}) {
  const styles = useThemeStyles(createStyles);
  const isFull = room.memberCount >= room.max_participants;
  return (
    <View style={styles.row}>
      <View style={styles.rowMeta}>
        <Text style={styles.rowTitle}>{room.title}</Text>
        <Text style={styles.rowSubtitle}>
          {room.memberCount}/{room.max_participants} active
        </Text>
      </View>
      <Button
        label={isFull ? 'Full' : 'Join'}
        variant="secondary"
        disabled={isFull || disabled}
        onPress={() => onJoin(room.id)}
        style={styles.joinButton}
      />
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
        <Text style={styles.rowTitle}>{peer.display_name}</Text>
      </View>
      <Text style={styles.peerBadge}>{peer.study_niche}</Text>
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
      try {
        await joinOpenRoom.mutateAsync(roomId);
        navigation.navigate('GroupStudyRoom', { roomId });
      } catch (err) {
        setActionError(redactErrorForUser(err));
      }
    },
    [isOffline, joinOpenRoom, navigation],
  );

  return (
    <Screen>
      <Text style={styles.title} accessibilityRole="header">
        Group Study
      </Text>
      <Text style={styles.subtitle}>
        Matched with 5–6 learners in{' '}
        <Text style={styles.nicheHighlight}>{myNiche ?? 'your niche'}</Text>.
      </Text>

      {actionError || matchmaking.error ? (
        <StatusBanner
          message={actionError ?? matchmaking.error ?? ''}
          tone="error"
        />
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Niche Matchmaking Queue</Text>
        <Text style={styles.cardDescription}>
          Automatically joins an active {myNiche ?? 'niche'} room with &lt;6
          learners, or groups 5–6 waiting peers into a new LiveKit room.
        </Text>

        {matchmaking.status === 'waiting' ? (
          <View style={styles.queueBox}>
            <Text style={styles.queueStatus}>
              Waiting in {myNiche} queue: {matchmaking.waitingCount} /{' '}
              {matchmaking.neededCount} peers ready
            </Text>
            <Button
              label="Cancel Queue"
              variant="secondary"
              loading={matchmaking.isCancelling}
              disabled={isOffline}
              onPress={matchmaking.cancelMatchmaking}
            />
          </View>
        ) : (
          <Button
            label={
              isOffline
                ? 'Offline — Reconnect to Match'
                : `Find ${myNiche ?? 'Study'} Group`
            }
            loading={matchmaking.isStarting}
            disabled={!myNiche || isOffline}
            onPress={matchmaking.startMatchmaking}
          />
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.cardTitle}>Open Rooms (&lt;6 Cap)</Text>
          <Button
            label="Refresh"
            variant="ghost"
            disabled={isOffline}
            onPress={() => void refetchRooms()}
            style={styles.refreshBtn}
          />
        </View>
        {isRoomsLoading ? (
          <Text style={styles.muted}>Checking active rooms…</Text>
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
          <Text style={styles.muted}>
            No open {myNiche ?? ''} rooms right now. Join the queue above to
            start one!
          </Text>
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

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Peers in {myNiche ?? 'Niche'}</Text>
        {isPeersLoading ? (
          <Text style={styles.muted}>Loading peers…</Text>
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
          <Text style={styles.muted}>No other peers in this niche yet.</Text>
        ) : (
          <>
            {peers.map((peer) => (
              <PeerRow key={peer.id} peer={peer} />
            ))}
            {hasNextPage ? (
              <Button
                label="Load more peers"
                variant="secondary"
                loading={isFetchingNextPage}
                disabled={isOffline}
                onPress={() => void fetchNextPage()}
                style={styles.loadMoreButton}
              />
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    title: {
      fontSize: 26,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    subtitle: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: spacing.xl,
    },
    nicheHighlight: {
      fontWeight: '700',
      color: colors.primaryText,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xs,
    },
    refreshBtn: {
      minHeight: 36,
      paddingVertical: 4,
      paddingHorizontal: spacing.sm,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.xs,
    },
    cardDescription: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
      marginBottom: spacing.md,
    },
    queueBox: {
      gap: spacing.sm,
    },
    queueStatus: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.primaryText,
      backgroundColor: colors.primarySoft,
      padding: spacing.md,
      borderRadius: radii.md,
    },
    muted: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    errorState: {
      gap: spacing.sm,
    },
    errorText: {
      fontSize: 13,
      color: colors.dangerText,
    },
    row: {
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
    },
    rowTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    rowSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    joinButton: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    peerIdentity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flex: 1,
    },
    peerAvatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
    },
    peerAvatarFallback: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    peerAvatarText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    peerBadge: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primaryText,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radii.full,
    },
    loadMoreButton: {
      marginTop: spacing.md,
    },
  });
