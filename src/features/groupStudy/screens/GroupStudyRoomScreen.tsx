import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
  type ViewToken,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth, useMyProfile } from '@features/auth';
<<<<<<< HEAD
import { isUuid, redactErrorForUser } from '@shared/security';
=======
import { useIsOffline } from '@shared/api';
import { redactErrorForUser } from '@shared/security';
>>>>>>> 66acf41 (4th commit)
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

import { KickVoteBanner } from '../components/KickVoteBanner';
import { ParticipantTile } from '../components/ParticipantTile';
import { RoomChatSheet } from '../components/RoomChatSheet';
import {
  type ParticipantMediaState,
  useGroupStudyRoom,
} from '../hooks/useGroupStudyRoom';
import type { GroupStudyStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<GroupStudyStackParamList, 'GroupStudyRoom'>;

function DockGlyph({
  kind,
  color,
  muted,
}: {
  kind: 'mic' | 'camera' | 'audioOnly' | 'chat' | 'leave';
  color: string;
  muted?: boolean;
}) {
  return (
    <View style={dockGlyphStyles.box} accessibilityElementsHidden>
      {kind === 'mic' ? (
        <>
          <View style={[dockGlyphStyles.micBody, { borderColor: color }]} />
          <View
            style={[dockGlyphStyles.micBase, { backgroundColor: color }]}
          />
          {muted ? (
            <View
              style={[dockGlyphStyles.slash, { backgroundColor: color }]}
            />
          ) : null}
        </>
      ) : null}

      {kind === 'camera' ? (
        <>
          <View style={[dockGlyphStyles.camFrame, { borderColor: color }]} />
          <View
            style={[dockGlyphStyles.camLens, { backgroundColor: color }]}
          />
          {muted ? (
            <View
              style={[dockGlyphStyles.slash, { backgroundColor: color }]}
            />
          ) : null}
        </>
      ) : null}

      {kind === 'audioOnly' ? (
        <View style={dockGlyphStyles.barsRow}>
          <View
            style={[
              dockGlyphStyles.bar,
              dockGlyphStyles.barShort,
              { backgroundColor: color },
            ]}
          />
          <View
            style={[
              dockGlyphStyles.bar,
              dockGlyphStyles.barTall,
              { backgroundColor: color },
            ]}
          />
          <View
            style={[
              dockGlyphStyles.bar,
              dockGlyphStyles.barMid,
              { backgroundColor: color },
            ]}
          />
        </View>
      ) : null}

      {kind === 'chat' ? (
        <View style={[dockGlyphStyles.chatBox, { borderColor: color }]}>
          <View
            style={[dockGlyphStyles.chatLine, { backgroundColor: color }]}
          />
        </View>
      ) : null}

      {kind === 'leave' ? (
        <View style={dockGlyphStyles.leaveRow}>
          <View style={[dockGlyphStyles.doorFrame, { borderColor: color }]} />
          <View
            style={[dockGlyphStyles.arrowStem, { backgroundColor: color }]}
          />
        </View>
      ) : null}
    </View>
  );
}

const dockGlyphStyles = StyleSheet.create({
  box: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBody: {
    width: 7,
    height: 10,
    borderRadius: 3.5,
    borderWidth: 1.75,
  },
  micBase: {
    width: 8,
    height: 1.75,
    borderRadius: 1,
    marginTop: 2,
  },
  camFrame: {
    width: 15,
    height: 11,
    borderRadius: 3,
    borderWidth: 1.75,
  },
  camLens: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  slash: {
    position: 'absolute',
    width: 18,
    height: 1.75,
    borderRadius: 1,
    transform: [{ rotate: '-45deg' }],
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    height: 14,
  },
  bar: {
    width: 2.5,
    borderRadius: 1.5,
  },
  barShort: {
    height: 6,
  },
  barMid: {
    height: 10,
  },
  barTall: {
    height: 14,
  },
  chatBox: {
    width: 15,
    height: 12,
    borderRadius: 3.5,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatLine: {
    width: 7,
    height: 1.75,
    borderRadius: 1,
  },
  leaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  doorFrame: {
    width: 8,
    height: 13,
    borderWidth: 1.75,
    borderRightWidth: 0,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  arrowStem: {
    width: 7,
    height: 2,
    borderRadius: 1,
  },
});

export function GroupStudyRoomScreen({ route, navigation }: Props) {
  useKeepAwake();

  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useThemeStyles(createStyles);
<<<<<<< HEAD
  const rawRoomId = route.params?.roomId ?? '';
  const roomId = isUuid(rawRoomId) ? rawRoomId.trim() : '';
=======
  const isOffline = useIsOffline();
  const roomId = route.params?.roomId ?? '';
>>>>>>> 66acf41 (4th commit)
  const { userId } = useAuth();
  const { data: myProfile } = useMyProfile(userId);
  const myDisplayName = myProfile?.display_name ?? 'Learner';

  const {
    roomDetails,
    roomMembers,
    participants,
    connectionState,
    connectionError,
    mediaError,
    kickedMessage,
    isRoomDataError,
    roomDataError,
    micEnabled,
    cameraEnabled,
    audioOnlyMode,
    activeVote,
    hasVotedOnCurrent,
    chatMessages,
    retryConnect,
    retryRoomData,
    setVisibleParticipantKeys,
    setIsChatOverlayOpen,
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
  const [seenChatCount, setSeenChatCount] = useState(0);
  const [gridHeight, setGridHeight] = useState(0);

  useEffect(() => {
    setIsChatOverlayOpen(chatOpen);
    if (chatOpen) {
      setSeenChatCount(chatMessages.length);
    }
  }, [chatMessages.length, chatOpen, setIsChatOverlayOpen]);

  const hasUnreadChat = !chatOpen && chatMessages.length > seenChatCount;

  const [voteFeedbackError, setVoteFeedbackError] = useState<string | null>(
    null,
  );
  const intentionalExitRef = useRef(false);

  const exitToLobby = useCallback(() => {
    intentionalExitRef.current = true;
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('GroupStudyLobby');
    }
  }, [navigation]);

  // Ensure hardware back / gestures don't leave ghost room memberships in Postgres
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (intentionalExitRef.current || kickedMessage || !roomId) {
        return;
      }
      event.preventDefault();
      Alert.alert(
        'Leave Study Room?',
        'Leaving disconnects your LiveKit call and frees your spot in this room.',
        [
          { text: 'Stay', style: 'cancel' },
          {
            text: 'Leave Room',
            style: 'destructive',
            onPress: () => {
              intentionalExitRef.current = true;
              void leaveRoom()
                .catch(() => undefined)
                .finally(() => navigation.dispatch(event.data.action));
            },
          },
        ],
      );
    });
    return unsubscribe;
  }, [kickedMessage, leaveRoom, navigation, roomId]);

  // Pause off-screen remote video streams based on FlatList viewability
  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 40,
  }).current;

  const onViewableItemsChanged = useRef(
    ({
      viewableItems,
    }: {
      viewableItems: Array<ViewToken<ParticipantMediaState>>;
    }) => {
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
                setVoteFeedbackError(redactErrorForUser(err));
              });
            },
          },
        ],
      );
    },
    [initiateVote],
  );

  const count = participants.length;
  const numColumns = count <= 2 ? 1 : 2;
  const rowCount =
    count <= 1 ? 1 : count === 2 ? 2 : Math.ceil(count / 2);
  const gridGap = spacing.sm;
  const computedTileHeight =
    gridHeight > 0
      ? Math.max(
          148,
          Math.floor(
            (gridHeight - gridGap * Math.max(0, rowCount - 1) - spacing.xs) /
              rowCount,
          ),
        )
      : undefined;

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
          tileHeight={computedTileHeight}
          onRequestVoteRemove={handleRequestVoteRemove}
        />
      </View>
    ),
    [
      audioOnlyMode,
      computedTileHeight,
      handleRequestVoteRemove,
      styles.tileWrapper,
    ],
  );

  const handleLeave = async () => {
    try {
      await leaveRoom();
      exitToLobby();
    } catch (err) {
      Alert.alert(
        'Could Not Sync Room Exit',
        `${redactErrorForUser(err)}\n\nYou can retry leaving cleanly or exit to the lobby now.`,
        [
          {
            text: 'Exit Anyway',
            style: 'destructive',
            onPress: exitToLobby,
          },
          {
            text: 'Retry Leave',
            onPress: () => void handleLeave(),
          },
        ],
      );
    }
  };

  if (!roomId) {
    return (
      <Screen scrollable={false}>
        <View style={styles.centered}>
          <StatusBanner message="Invalid study room link." tone="error" />
          <Button label="Return to Lobby" onPress={exitToLobby} />
        </View>
      </Screen>
    );
  }

  if (kickedMessage) {
    return (
      <Screen scrollable={false}>
        <View style={styles.centered}>
          <StatusBanner message={kickedMessage} tone="error" />
          <Button label="Return to Lobby" onPress={exitToLobby} />
        </View>
      </Screen>
    );
  }

  const controlsDisabled = connectionState !== 'connected';
  const effectiveMemberCount = Math.max(
    roomMembers.length,
    participants.length,
  );
  const showSoloOpenBanner =
    connectionState !== 'error' &&
    connectionState !== 'disconnected' &&
    !activeVote &&
    effectiveMemberCount === 1;

  return (
    <Screen scrollable={false} style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text
            style={styles.title}
            numberOfLines={1}
            ellipsizeMode="tail"
            accessibilityRole="header"
          >
            {roomDetails?.title ?? 'Study Lounge'}
          </Text>
          <Text style={styles.subtitle}>
            {roomDetails?.study_niche ?? 'Study'} ·{' '}
            <Text style={tabularNums}>
              {effectiveMemberCount}/{roomDetails?.max_participants ?? 6}
            </Text>{' '}
            members
          </Text>
        </View>

        <View
          style={[
            styles.liveStatusPill,
            connectionState === 'connected'
              ? styles.liveStatusActive
              : styles.liveStatusMuted,
          ]}
        >
          <View
            style={[
              styles.liveDot,
              {
                backgroundColor:
                  connectionState === 'connected'
                    ? colors.successText
                    : colors.textMuted,
              },
            ]}
          />
          <Text style={styles.liveLabel}>
            {audioOnlyMode
              ? 'Audio Only'
              : connectionState === 'connected'
                ? 'Live'
                : 'Syncing'}
          </Text>
        </View>
      </View>

      {mediaError ? <StatusBanner message={mediaError} tone="error" /> : null}

      {isRoomDataError ? (
        <View style={styles.dataErrorRow}>
          <StatusBanner
            message={
              roomDataError ??
              'Unable to refresh room details or vote status.'
            }
            tone="error"
          />
          <Button
            label="Retry Room Sync"
            variant="secondary"
            onPress={retryRoomData}
            style={styles.retrySyncButton}
          />
        </View>
      ) : null}

      {voteFeedbackError ? (
        <StatusBanner message={voteFeedbackError} tone="error" />
      ) : null}

      {showSoloOpenBanner ? (
        <View style={styles.soloOpenBanner} accessibilityRole="text">
          <View style={styles.soloOpenDot} accessibilityElementsHidden />
          <Text style={styles.soloOpenText}>
            Your table is open — other {roomDetails?.study_niche ?? 'study'}{' '}
            peers can now see and join this room.
          </Text>
        </View>
      ) : null}

      <View
        style={styles.gridStage}
        onLayout={(event) => setGridHeight(event.nativeEvent.layout.height)}
      >
        {activeVote ? (
          <View style={styles.floatingVoteWrap}>
            <KickVoteBanner
              vote={activeVote}
              isTargetedUser={activeVote.targetUserId === userId}
              hasVoted={hasVotedOnCurrent}
              isSubmitting={isCastingVote}
              onCastVote={(voteId, choice) => {
                setVoteFeedbackError(null);
                void castVote(voteId, choice).catch((err) => {
                  setVoteFeedbackError(redactErrorForUser(err));
                });
              }}
            />
          </View>
        ) : null}

        {connectionState === 'connecting' ? (
          <View style={styles.skeletonStage}>
            <View style={styles.skeletonRow}>
              <SkeletonBox
                width="48%"
                height={180}
                borderRadius={radii.lg}
              />
              <SkeletonBox
                width="48%"
                height={180}
                borderRadius={radii.lg}
              />
            </View>
            <Text style={styles.connectingText}>
              Joining secure study lounge...
            </Text>
          </View>
        ) : connectionState === 'error' || connectionState === 'disconnected' ? (
          <View style={styles.centered}>
            <StatusBanner
              message={
                connectionError ??
                'Disconnected from the study room. Retry or leave below.'
              }
              tone="error"
            />
            <Button label="Reconnect Room" onPress={retryConnect} />
            <Button
              label="Leave Room"
              variant="secondary"
              loading={isLeaving}
              onPress={() => void handleLeave()}
            />
          </View>
        ) : (
          <FlatList
            key={`grid-cols-${numColumns}`}
            data={participants}
            keyExtractor={keyExtractor}
            numColumns={numColumns}
            columnWrapperStyle={numColumns === 2 ? styles.gridRow : undefined}
            contentContainerStyle={styles.gridContent}
            viewabilityConfig={viewabilityConfig}
            onViewableItemsChanged={onViewableItemsChanged}
            renderItem={renderParticipantItem}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <Text style={styles.emptyText}>Waiting for peers to join...</Text>
            }
          />
        )}
      </View>

      {/* Floating bottom studio control dock */}
      <View
        style={[
          styles.dock,
          isDark ? styles.dockShadowDark : styles.dockShadowLight,
          { marginBottom: Math.max(insets.bottom, spacing.sm) },
        ]}
      >
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
          disabled={controlsDisabled}
          onPress={() => void toggleMic()}
          scaleTo={0.94}
          style={[
            styles.dockItem,
            !micEnabled && styles.dockItemMutedDanger,
            controlsDisabled && styles.dockDisabled,
          ]}
        >
          <DockGlyph
            kind="mic"
            muted={!micEnabled}
            color={micEnabled ? colors.text : colors.dangerText}
          />
          <Text
            style={[
              styles.dockLabel,
              !micEnabled && styles.dockLabelDanger,
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {micEnabled ? 'Mic' : 'Muted'}
          </Text>
        </PressableScale>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
          disabled={audioOnlyMode || controlsDisabled}
          onPress={() => void toggleCamera()}
          scaleTo={0.94}
          style={[
            styles.dockItem,
            cameraEnabled && !audioOnlyMode && styles.dockItemActive,
            (audioOnlyMode || controlsDisabled) && styles.dockDisabled,
          ]}
        >
          <DockGlyph
            kind="camera"
            muted={!cameraEnabled || audioOnlyMode}
            color={
              cameraEnabled && !audioOnlyMode ? colors.primaryText : colors.text
            }
          />
          <Text
            style={[
              styles.dockLabel,
              cameraEnabled && !audioOnlyMode && styles.dockLabelActive,
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {cameraEnabled && !audioOnlyMode ? 'Cam On' : 'Cam'}
          </Text>
        </PressableScale>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={
            audioOnlyMode ? 'Disable audio-only mode' : 'Enable audio-only mode'
          }
          accessibilityState={{ selected: audioOnlyMode }}
          onPress={() => void toggleAudioOnlyMode()}
          scaleTo={0.94}
          style={[styles.dockItem, audioOnlyMode && styles.dockItemActive]}
        >
          <DockGlyph
            kind="audioOnly"
            color={audioOnlyMode ? colors.primaryText : colors.text}
          />
          <Text
            style={[styles.dockLabel, audioOnlyMode && styles.dockLabelActive]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {audioOnlyMode ? 'Audio' : 'Video'}
          </Text>
        </PressableScale>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={
            hasUnreadChat
              ? 'Open room chat, unread messages'
              : 'Open room chat'
          }
          disabled={controlsDisabled}
          onPress={() => setChatOpen(true)}
          scaleTo={0.94}
          style={[styles.dockItem, controlsDisabled && styles.dockDisabled]}
        >
          <View style={styles.chatIconWrap}>
            <DockGlyph kind="chat" color={colors.text} />
            {hasUnreadChat ? <View style={styles.unreadDot} /> : null}
          </View>
          <Text style={styles.dockLabel} numberOfLines={1}>
            Chat
          </Text>
        </PressableScale>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Leave study room"
          disabled={isLeaving}
          onPress={() => void handleLeave()}
          scaleTo={0.94}
          style={[styles.dockItem, styles.dockLeavePill]}
        >
          {isLeaving ? (
            <ActivityIndicator size="small" color={colors.dangerText} />
          ) : (
            <DockGlyph kind="leave" color={colors.dangerText} />
          )}
          <Text style={styles.dockLeaveLabel} numberOfLines={1}>
            Leave
          </Text>
        </PressableScale>
      </View>

      <RoomChatSheet
        visible={chatOpen}
        messages={chatMessages}
        isConnected={connectionState === 'connected'}
        isOffline={isOffline}
        onClose={() => setChatOpen(false)}
        onSend={sendChatMessage}
      />
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: 0,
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
      gap: 2,
    },
    title: {
      ...typography.heading,
      fontSize: 19,
      color: colors.text,
    },
    subtitle: {
      ...typography.caption,
      color: colors.textSecondary,
      fontWeight: '400',
    },
    liveStatusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: radii.pill,
      borderWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
    },
    liveStatusActive: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    liveStatusMuted: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    liveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    liveLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.text,
    },
    soloOpenBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginBottom: spacing.sm,
      borderRadius: radii.md,
      borderWidth: 1,
      borderLeftWidth: 3,
      borderColor: colors.primaryBorder,
      borderLeftColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    soloOpenDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: colors.primary,
    },
    soloOpenText: {
      ...typography.caption,
      flex: 1,
      fontWeight: '500',
      color: colors.primaryText,
      lineHeight: 18,
    },
    gridStage: {
      flex: 1,
      position: 'relative',
    },
    floatingVoteWrap: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 20,
    },
    skeletonStage: {
      flex: 1,
      justifyContent: 'center',
      gap: spacing.lg,
    },
    skeletonRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    connectingText: {
      ...typography.body,
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    gridContent: {
      gap: spacing.sm,
      paddingBottom: spacing.xs,
    },
    gridRow: {
      gap: spacing.sm,
    },
    tileWrapper: {
      flex: 1,
    },
    emptyText: {
      textAlign: 'center',
      color: colors.textSecondary,
      marginTop: spacing.xl,
    },
    dataErrorRow: {
      marginBottom: spacing.xs,
      gap: spacing.xs,
    },
    retrySyncButton: {
      minHeight: 40,
      alignSelf: 'flex-start',
    },
    dock: {
      ...hairline.card(colors),
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
      borderRadius: radii.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      marginTop: spacing.sm,
    },
    dockShadowLight: {
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 4,
    },
    dockShadowDark: {
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.42,
      shadowRadius: 12,
      elevation: 4,
    },
    dockItem: {
      flex: 1,
      minHeight: 48,
      borderRadius: radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      paddingHorizontal: 4,
    },
    dockItemActive: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    dockItemMutedDanger: {
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    dockDisabled: {
      opacity: 0.45,
    },
    dockLabel: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    dockLabelActive: {
      color: colors.primaryText,
    },
    dockLabelDanger: {
      color: colors.dangerText,
    },
    dockLeavePill: {
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorderStrong,
    },
    dockLeaveLabel: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.dangerText,
    },
    chatIconWrap: {
      position: 'relative',
    },
    unreadDot: {
      position: 'absolute',
      top: -2,
      right: -3,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.accent,
      borderWidth: 1,
      borderColor: colors.surface,
    },
  });
