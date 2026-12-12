import { AudioSession } from '@livekit/react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type DisconnectReason,
  type Participant,
  type RemoteParticipant,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
  VideoQuality,
} from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { queryKeys, supabase } from '@shared/api';
import { sanitizePlainText } from '@shared/security';

import {
  castKickVote,
  fetchLiveKitToken,
  fetchRoomDetails,
  fetchRoomMembersWithProfiles,
  initiateKickVote,
  leaveStudyRoom,
  resolveKickVote,
} from '../api/groupStudyApi';
import type { ActiveKickVote, RoomChatMessage } from '../types';

export interface ParticipantMediaState {
  key: string;
  displayName: string;
  avatarUrl: string | null;
  isLocal: boolean;
  isSpeaking: boolean;
  isMicEnabled: boolean;
  isCameraEnabled: boolean;
  isVideoPaused: boolean;
  participant: Participant;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function parseParticipantAvatar(metadata?: string): string | null {
  if (!metadata) {
    return null;
  }
  try {
    const parsed = JSON.parse(metadata) as { avatarUrl?: unknown };
    return typeof parsed.avatarUrl === 'string' &&
      parsed.avatarUrl.startsWith('https://')
      ? parsed.avatarUrl
      : null;
  } catch {
    return null;
  }
}

export function useGroupStudyRoom(
  roomId: string,
  userId: string | null,
  myDisplayName: string,
) {
  const client = useQueryClient();
  const roomRef = useRef<Room | null>(null);

  const [connectionState, setConnectionState] = useState<
    'connecting' | 'connected' | 'disconnected' | 'error'
  >('connecting');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [kickedMessage, setKickedMessage] = useState<string | null>(null);

  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [audioOnlyMode, setAudioOnlyMode] = useState(false);
  const [isAppActive, setIsAppActive] = useState(
    AppState.currentState === 'active',
  );
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(new Set());
  const [renderTick, setRenderTick] = useState(0);

  const [activeVote, setActiveVote] = useState<ActiveKickVote | null>(null);
  const [hasVotedOnCurrent, setHasVotedOnCurrent] = useState(false);
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>([]);

  const { data: roomDetails } = useQuery({
    queryKey: queryKeys.groupStudy.room(roomId),
    queryFn: () => fetchRoomDetails(roomId),
    enabled: Boolean(roomId),
  });

  const { data: roomMembers = [] } = useQuery({
    queryKey: queryKeys.groupStudy.roomMembers(roomId),
    queryFn: () => fetchRoomMembersWithProfiles(roomId),
    enabled: Boolean(roomId),
  });

  const memberProfileMap = useMemo(
    () => new Map(roomMembers.map((m) => [m.userId, m])),
    [roomMembers],
  );

  // Sync remote video subscriptions/pauses whenever audioOnlyMode, visibility, or AppState changes
  const syncRemoteVideoTracks = useCallback(
    (room: Room | null) => {
      if (!room) {
        return;
      }

      room.remoteParticipants.forEach((remote: RemoteParticipant) => {
        const isVisible = visibleKeys.size === 0 || visibleKeys.has(remote.identity);
        const shouldReceiveVideo = !audioOnlyMode && isAppActive && isVisible;

        remote.trackPublications.forEach((pub) => {
          if (
            pub instanceof RemoteTrackPublication &&
            pub.kind === Track.Kind.Video
          ) {
            if (audioOnlyMode) {
              pub.setEnabled(false);
              pub.setSubscribed(false);
            } else {
              if (!pub.isSubscribed) {
                pub.setSubscribed(true);
              }
              pub.setEnabled(shouldReceiveVideo);
              if (shouldReceiveVideo) {
                pub.setVideoQuality(VideoQuality.MEDIUM);
              }
            }
          }
        });
      });
    },
    [audioOnlyMode, isAppActive, visibleKeys],
  );

  useEffect(() => {
    syncRemoteVideoTracks(roomRef.current);
  }, [syncRemoteVideoTracks, renderTick]);

  // Pause all remote video when app enters background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      setIsAppActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Load any already-open anonymous vote on room join
  useEffect(() => {
    if (!roomId || !userId) {
      return;
    }

    void (async () => {
      const { data: openVote } = await supabase
        .from('room_kick_votes_public')
        .select(
          'id, room_id, target_user_id, status, active_member_count, yes_count, expires_at',
        )
        .eq('room_id', roomId)
        .eq('status', 'open')
        .gt('expires_at', new Date().toISOString())
        .maybeSingle();

      if (!openVote) {
        return;
      }

      const targetMember = memberProfileMap.get(openVote.target_user_id);
      setActiveVote({
        voteId: openVote.id,
        roomId: openVote.room_id,
        targetUserId: openVote.target_user_id,
        targetDisplayName: targetMember?.displayName ?? 'Participant',
        yesCount: openVote.yes_count,
        activeMemberCount: openVote.active_member_count,
        expiresAt: openVote.expires_at,
      });

      const { data: myBallot } = await supabase
        .from('kick_vote_ballots')
        .select('vote_id')
        .eq('vote_id', openVote.id)
        .eq('voter_user_id', userId)
        .maybeSingle();

      setHasVotedOnCurrent(Boolean(myBallot));
    })();
  }, [memberProfileMap, roomId, userId]);

  // Connect to LiveKit using backend-issued short-lived token
  useEffect(() => {
    if (!roomId || !userId) {
      return;
    }

    let cancelled = false;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });
    roomRef.current = room;

    const bump = () => setRenderTick((t) => t + 1);

    room
      .on(RoomEvent.ParticipantConnected, bump)
      .on(RoomEvent.ParticipantDisconnected, bump)
      .on(RoomEvent.TrackSubscribed, bump)
      .on(RoomEvent.TrackUnsubscribed, bump)
      .on(RoomEvent.TrackMuted, bump)
      .on(RoomEvent.TrackUnmuted, bump)
      .on(RoomEvent.LocalTrackPublished, bump)
      .on(RoomEvent.LocalTrackUnpublished, bump)
      .on(RoomEvent.ActiveSpeakersChanged, bump)
      .on(RoomEvent.Disconnected, (_reason?: DisconnectReason) => {
        if (!cancelled) {
          setConnectionState('disconnected');
        }
      })
      .on(RoomEvent.DataReceived, (payload: Uint8Array, participant?: RemoteParticipant) => {
        try {
          const decoded = JSON.parse(textDecoder.decode(payload)) as {
            type?: string;
            text?: string;
            sentAt?: string;
          };
          if (decoded.type === 'chat' && typeof decoded.text === 'string') {
            const safeText = sanitizePlainText(decoded.text, 1000);
            if (!safeText) {
              return;
            }
            const senderDisplayName = sanitizePlainText(
              participant?.name ||
                memberProfileMap.get(participant?.identity ?? '')?.displayName ||
                'Peer',
              50,
            );

            setChatMessages((prev) => [
              ...prev.slice(-99),
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                senderDisplayName,
                text: safeText,
                sentAt: decoded.sentAt ?? new Date().toISOString(),
                isLocal: false,
              },
            ]);
          }
        } catch {
          // Ignore malformed data packets
        }
      });

    void (async () => {
      try {
        setConnectionState('connecting');
        setConnectionError(null);

        await AudioSession.startAudioSession();
        const creds = await fetchLiveKitToken(roomId);

        if (cancelled) {
          return;
        }

        await room.connect(creds.livekitUrl, creds.token);
        await room.localParticipant.setMicrophoneEnabled(true);

        if (cancelled) {
          await room.disconnect();
          return;
        }

        setMicEnabled(true);
        setCameraEnabled(false);
        setConnectionState('connected');
        bump();
      } catch (err) {
        if (!cancelled) {
          setConnectionState('error');
          setConnectionError(
            err instanceof Error ? err.message : 'Unable to join room',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      roomRef.current = null;
      void room.disconnect();
      void AudioSession.stopAudioSession();
    };
  }, [memberProfileMap, roomId, userId]);

  // Supabase Realtime channel for room membership & anonymous vote-to-kick
  useEffect(() => {
    if (!roomId || !userId) {
      return;
    }

    let isMounted = true;
    const channel = supabase
      .channel(`room:${roomId}`)
      .on('broadcast', { event: 'room_members_changed' }, () => {
        if (!isMounted) {
          return;
        }
        void client.invalidateQueries({
          queryKey: queryKeys.groupStudy.roomMembers(roomId),
        });
      })
      .on('broadcast', { event: 'kick_vote_started' }, ({ payload }) => {
        if (!isMounted || !payload?.voteId) {
          return;
        }
        setActiveVote({
          voteId: String(payload.voteId),
          roomId,
          targetUserId: String(payload.targetUserId),
          targetDisplayName: sanitizePlainText(
            String(payload.targetDisplayName ?? 'Participant'),
            50,
          ),
          yesCount: Number(payload.yesCount ?? 1),
          activeMemberCount: Number(payload.activeMemberCount ?? 2),
          expiresAt: String(payload.expiresAt),
        });
        setHasVotedOnCurrent(false);
      })
      .on('broadcast', { event: 'kick_vote_updated' }, ({ payload }) => {
        if (!isMounted || !payload?.voteId) {
          return;
        }
        setActiveVote((prev) =>
          prev && prev.voteId === payload.voteId
            ? {
                ...prev,
                yesCount: Number(payload.yesCount ?? prev.yesCount),
              }
            : prev,
        );
      })
      .on('broadcast', { event: 'kick_vote_passed' }, ({ payload }) => {
        if (!isMounted) {
          return;
        }
        setActiveVote(null);
        setHasVotedOnCurrent(false);
        void client.invalidateQueries({
          queryKey: queryKeys.groupStudy.roomMembers(roomId),
        });

        if (payload?.targetUserId === userId) {
          setKickedMessage(
            'You were removed from this study session by a majority vote.',
          );
          void roomRef.current?.disconnect();
        }
      })
      .on('broadcast', { event: 'kick_vote_expired' }, () => {
        if (!isMounted) {
          return;
        }
        setActiveVote(null);
        setHasVotedOnCurrent(false);
      })
      .subscribe();

    return () => {
      isMounted = false;
      void channel.unsubscribe().then(() => supabase.removeChannel(channel));
    };
  }, [client, roomId, userId]);

  // Auto-resolve expired 30-second votes
  useEffect(() => {
    if (!activeVote) {
      return;
    }
    const msLeft = new Date(activeVote.expiresAt).getTime() - Date.now();
    if (msLeft <= 0) {
      void resolveKickVote(activeVote.voteId).catch(() => {});
      setActiveVote(null);
      return;
    }

    const timer = setTimeout(() => {
      void resolveKickVote(activeVote.voteId).catch(() => {});
    }, msLeft + 250);

    return () => clearTimeout(timer);
  }, [activeVote]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room) {
      return;
    }
    const next = !micEnabled;
    await room.localParticipant.setMicrophoneEnabled(next);
    setMicEnabled(next);
    setRenderTick((t) => t + 1);
  }, [micEnabled]);

  const toggleCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room || audioOnlyMode) {
      return;
    }
    const next = !cameraEnabled;
    await room.localParticipant.setCameraEnabled(next);
    setCameraEnabled(next);
    setRenderTick((t) => t + 1);
  }, [audioOnlyMode, cameraEnabled]);

  const toggleAudioOnlyMode = useCallback(async () => {
    const room = roomRef.current;
    const next = !audioOnlyMode;
    setAudioOnlyMode(next);

    if (next && room && cameraEnabled) {
      await room.localParticipant.setCameraEnabled(false);
      setCameraEnabled(false);
    }
    setRenderTick((t) => t + 1);
  }, [audioOnlyMode, cameraEnabled]);

  const sendChatMessage = useCallback(
    async (rawText: string) => {
      const room = roomRef.current;
      const text = sanitizePlainText(rawText, 1000);
      if (!room || !text) {
        return;
      }

      const sentAt = new Date().toISOString();
      const encoded = textEncoder.encode(
        JSON.stringify({ type: 'chat', text, sentAt }),
      ) as Uint8Array<ArrayBuffer>;
      await room.localParticipant.publishData(encoded, { reliable: true });

      setChatMessages((prev) => [
        ...prev.slice(-99),
        {
          id: `${Date.now()}-local`,
          senderDisplayName: myDisplayName,
          text,
          sentAt,
          isLocal: true,
        },
      ]);
    },
    [myDisplayName],
  );

  const leaveMutation = useMutation({
    mutationFn: async () => {
      await roomRef.current?.disconnect();
      await leaveStudyRoom(roomId);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.groupStudy.all });
    },
  });

  const initiateVoteMutation = useMutation({
    mutationFn: (targetUserId: string) =>
      initiateKickVote(roomId, targetUserId),
    onSuccess: () => {
      setHasVotedOnCurrent(true);
    },
  });

  const castVoteMutation = useMutation({
    mutationFn: ({ voteId, choice }: { voteId: string; choice: 'yes' | 'no' }) =>
      castKickVote(voteId, choice),
    onSuccess: () => {
      setHasVotedOnCurrent(true);
    },
  });

  // Build strict non-PII participant view models (display_name + avatar_url only)
  const participants = useMemo<ParticipantMediaState[]>(() => {
    const room = roomRef.current;
    if (!room) {
      return [];
    }

    const list: Participant[] = [
      room.localParticipant,
      ...Array.from(room.remoteParticipants.values()),
    ];

    return list.map((participant) => {
      const isLocal = participant === room.localParticipant;
      const memberProfile = memberProfileMap.get(participant.identity);
      const displayName =
        participant.name || memberProfile?.displayName || 'Learner';
      const avatarUrl =
        parseParticipantAvatar(participant.metadata) ??
        memberProfile?.avatarUrl ??
        null;

      const isVisible =
        isLocal || visibleKeys.size === 0 || visibleKeys.has(participant.identity);
      const isVideoPaused = !isLocal && (audioOnlyMode || !isAppActive || !isVisible);

      return {
        key: participant.identity,
        displayName,
        avatarUrl,
        isLocal,
        isSpeaking: participant.isSpeaking,
        isMicEnabled: participant.isMicrophoneEnabled,
        isCameraEnabled:
          participant.isCameraEnabled && !(isLocal && audioOnlyMode),
        isVideoPaused,
        participant,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    audioOnlyMode,
    isAppActive,
    memberProfileMap,
    renderTick,
    visibleKeys,
  ]);

  return {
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
    setVisibleParticipantKeys: setVisibleKeys,
    toggleMic,
    toggleCamera,
    toggleAudioOnlyMode,
    sendChatMessage,
    leaveRoom: () => leaveMutation.mutateAsync(),
    isLeaving: leaveMutation.isPending,
    initiateVote: (targetUserId: string) =>
      initiateVoteMutation.mutateAsync(targetUserId),
    isInitiatingVote: initiateVoteMutation.isPending,
    castVote: (voteId: string, choice: 'yes' | 'no') =>
      castVoteMutation.mutateAsync({ voteId, choice }),
    isCastingVote: castVoteMutation.isPending,
  };
}
