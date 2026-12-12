import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
  type ViewToken,
} from 'react-native';

import { useAuth, useMyProfile } from '@features/auth';
import { Button, colors, radii, Screen, spacing, StatusBanner } from '@shared/ui';

import { KickVoteBanner } from '../components/KickVoteBanner';
import { ParticipantTile } from '../components/ParticipantTile';
import { RoomChatSheet } from '../components/RoomChatSheet';
import {
  type ParticipantMediaState,
  useGroupStudyRoom,
} from '../hooks/useGroupStudyRoom';
import type { GroupStudyStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<GroupStudyStackParamList, 'GroupStudyRoom'>;

export function GroupStudyRoomScreen({ route, navigation }: Props) {
  const { roomId } = route.params;
  const { userId } = useAuth();
  const { data: myProfile } = useMyProfile(userId);
  const myDisplayName = myProfile?.display_name ?? 'Learner';

  const {
    roomDetails,
    roomMembers,
    participants,
    connectionState,
    connectionError,
    kickedMessage,
    micEnabled,
    cameraEnabled,
    audioOnlyMode,
    activeVote,
    hasVotedOnCurrent,
    chatMessages,
    setVisibleParticipantKeys,
    toggleMic,
    toggleCamera,
    toggleAudioOnlyMode,
    sendChatMessage,
    leaveRoom,
    isLeaving,
    initiateVote,
    castVote,
    isCastingVote,
  } = useGroupStudyRoom(roomId, userId, myDisplayName);

  const [chatOpen, setChatOpen] = useState(false);
  const [voteFeedbackError, setVoteFeedbackError] = useState<string | null>(null);

  // Pause off-screen remote video streams based on FlatList viewability
  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 40,
  }).current;

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<ViewToken<ParticipantMediaState>> }) => {
      const nextVisible = new Set<string>();
      for (const token of viewableItems) {
        if (token.isViewable && token.item?.key) {
          nextVisible.add(token.item.key);
        }
      }
      setVisibleParticipantKeys(nextVisible);
    },
  ).current;

  const handleRequestVoteRemove = useCallback(
    (targetKey: string, displayName: string) => {
      Alert.alert(
        'Vote to Remove Participant',
        `Start an anonymous 30-second vote to remove ${displayName} from this room? (>50% required)`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Start Vote',
            style: 'destructive',
            onPress: () => {
              setVoteFeedbackError(null);
              void initiateVote(targetKey).catch((err) => {
                setVoteFeedbackError(
                  err instanceof Error ? err.message : 'Unable to start vote',
                );
              });
            },
          },
        ],
      );
    },
    [initiateVote],
  );

  const keyExtractor = useCallback(
    (item: ParticipantMediaState) => item.key,
    [],
  );

  const renderParticipantItem = useCallback(
    ({ item }: { item: ParticipantMediaState }) => (
      <View style={styles.tileWrapper}>
        <ParticipantTile
          item={item}
          audioOnlyMode={audioOnlyMode}
          onRequestVoteRemove={handleRequestVoteRemove}
        />
      </View>
    ),
    [audioOnlyMode, handleRequestVoteRemove],
  );

  const handleLeave = async () => {
    try {
      await leaveRoom();
    } finally {
      navigation.goBack();
    }
  };

  if (kickedMessage) {
    return (
      <Screen scrollable={false}>
        <View style={styles.centered}>
          <StatusBanner message={kickedMessage} tone="error" />
          <Button
            label="Return to Lobby"
            onPress={() => navigation.goBack()}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scrollable={false} style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text style={styles.title} numberOfLines={1}>
            {roomDetails?.title ?? 'Study Room'}
          </Text>
          <Text style={styles.subtitle}>
            {roomDetails?.study_niche ?? 'Study'} • {roomMembers.length}/
            {roomDetails?.max_participants ?? 6} members
          </Text>
        </View>

        <Button
          label={audioOnlyMode ? 'Audio Only: ON' : 'Audio Only'}
          variant={audioOnlyMode ? 'primary' : 'secondary'}
          onPress={() => void toggleAudioOnlyMode()}
          style={styles.audioOnlyButton}
        />
      </View>

      {connectionError ? (
        <StatusBanner message={connectionError} tone="error" />
      ) : null}

      {voteFeedbackError ? (
        <StatusBanner message={voteFeedbackError} tone="error" />
      ) : null}

      {activeVote ? (
        <KickVoteBanner
          vote={activeVote}
          isTargetedUser={activeVote.targetUserId === userId}
          hasVoted={hasVotedOnCurrent}
          isSubmitting={isCastingVote}
          onCastVote={(voteId, choice) => {
            setVoteFeedbackError(null);
            void castVote(voteId, choice).catch((err) => {
              setVoteFeedbackError(
                err instanceof Error ? err.message : 'Unable to record vote',
              );
            });
          }}
        />
      ) : null}

      {connectionState === 'connecting' ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.connectingText}>
            Joining secure LiveKit room…
          </Text>
        </View>
      ) : (
        <FlatList
          data={participants}
          keyExtractor={keyExtractor}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.gridContent}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          renderItem={renderParticipantItem}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Waiting for peers to connect…</Text>
          }
        />
      )}

      <View style={styles.controlsBar}>
        <Button
          label={micEnabled ? 'Mute' : 'Unmute'}
          variant={micEnabled ? 'secondary' : 'danger'}
          onPress={() => void toggleMic()}
          style={styles.controlButton}
        />
        <Button
          label={cameraEnabled ? 'Cam Off' : 'Cam On'}
          variant={cameraEnabled ? 'primary' : 'secondary'}
          disabled={audioOnlyMode}
          onPress={() => void toggleCamera()}
          style={styles.controlButton}
        />
        <Button
          label={`Chat (${chatMessages.length})`}
          variant="secondary"
          onPress={() => setChatOpen(true)}
          style={styles.controlButton}
        />
        <Button
          label="Leave"
          variant="danger"
          loading={isLeaving}
          onPress={() => void handleLeave()}
          style={styles.controlButton}
        />
      </View>

      <RoomChatSheet
        visible={chatOpen}
        messages={chatMessages}
        onClose={() => setChatOpen(false)}
        onSend={sendChatMessage}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  headerMeta: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  audioOnlyButton: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  connectingText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  gridContent: {
    paddingBottom: spacing.md,
  },
  gridRow: {
    gap: spacing.md,
  },
  tileWrapper: {
    flex: 1,
  },
  emptyText: {
    textAlign: 'center',
    color: colors.textSecondary,
    marginTop: spacing.xl,
  },
  controlsBar: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  controlButton: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: spacing.xs,
  },
});
