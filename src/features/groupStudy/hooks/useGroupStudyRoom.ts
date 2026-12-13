import {
  AndroidAudioTypePresets,
  AudioSession,
} from '@livekit/react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DisconnectReason,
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
import {
  isHttpsUrl,
  isUuid,
  redactErrorForUser,
  sanitizePlainText,
} from '@shared/security';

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
    return typeof parsed.avatarUrl === 'string' && isHttpsUrl(parsed.avatarUrl)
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
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [kickedMessage, setKickedMessage] = useState<string | null>(null);
  const [connectAttempt, setConnectAttempt] = useState(0);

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

  const validRoomId = isUuid(roomId);

  const { data: roomDetails } = useQuery({
    queryKey: queryKeys.groupStudy.room(roomId),
    queryFn: () => fetchRoomDetails(roomId),
    enabled: validRoomId,
  });

  const { data: roomMembers = [] } = useQuery({
    queryKey: queryKeys.groupStudy.roomMembers(roomId),
    queryFn: () => fetchRoomMembersWithProfiles(roomId),
    enabled: validRoomId,
  });

  const memberProfileMap = useMemo(
    () => new Map(roomMembers.map((m) => [m.userId, m])),
    [roomMembers],
  );
  // Keep latest member lookup in a ref so Realtime profile updates never
  // force the LiveKit Room effect to disconnect and reconnect.
  const memberProfileMapRef = useRef(memberProfileMap);
  memberProfileMapRef.current = memberProfileMap;

  // Pause off-screen remote video streams and enforce audio-only mode cleanly
  const syncRemoteVideoTracks = useCallback(
    (room: Room | null) => {
      if (!room) {
        return;
      }

      room.remoteParticipants.forEach((remote: RemoteParticipant) => {
        const isVisible =
          visibleKeys.size === 0 || visibleKeys.has(remote.identity);
        const shouldReceiveVideo = !audioOnlyMode && isAppActive && isVisible;

        remote.trackPublications.forEach((pub) => {
          if (
            pub instanceof RemoteTrackPublication &&
            pub.kind === Track.Kind.Video
          ) {
            if (!pub.isSubscribed) {
              pub.setSubscribed(true);
            }
            pub.setEnabled(shouldReceiveVideo);
            if (shouldReceiveVideo) {
              pub.setVideoQuality(VideoQuality.MEDIUM);
            }
          }
        });
      });
    },
    [audioOnlyMode, isAppActive, visibleKeys],
  );

  const syncRemoteVideoTracksRef = useRef(syncRemoteVideoTracks);
  syncRemoteVideoTracksRef.current = syncRemoteVideoTracks;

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
    if (!validRoomId || !userId) {
      return;
    }

    let isMounted = true;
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

      if (!openVote || !isMounted) {
        return;
      }

      const targetMember = memberProfileMapRef.current.get(
        openVote.target_user_id,
      );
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

      if (isMounted) {
        setHasVotedOnCurrent(Boolean(myBallot));
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [roomId, userId]);

  // Connect to LiveKit once per (roomId, userId, connectAttempt) using short-lived backend JWT
  useEffect(() => {
    if (!validRoomId || !userId) {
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
      .on(RoomEvent.TrackSubscribed, () => {
        syncRemoteVideoTracksRef.current(room);
        bump();
      })
      .on(RoomEvent.TrackUnsubscribed, bump)
      .on(RoomEvent.TrackMuted, bump)
      .on(RoomEvent.TrackUnmuted, bump)
      .on(RoomEvent.LocalTrackPublished, bump)
      .on(RoomEvent.LocalTrackUnpublished, bump)
      .on(RoomEvent.ActiveSpeakersChanged, bump)
      .on(RoomEvent.Disconnected, (reason?: DisconnectReason) => {
        if (cancelled) {
          return;
        }
        if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
          setKickedMessage(
            'You were removed from this study session by a majority vote.',
          );
          return;
        }
        setConnectionState('disconnected');
      })
      .on(
        RoomEvent.DataReceived,
        (payload: Uint8Array, participant?: RemoteParticipant) => {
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
                  memberProfileMapRef.current.get(participant?.identity ?? '')
                    ?.displayName ||
                  'Peer',
                50,
              );

              const parsedSentAt =
                typeof decoded.sentAt === 'string' &&
                !Number.isNaN(Date.parse(decoded.sentAt))
                  ? decoded.sentAt
                  : new Date().toISOString();

              setChatMessages((prev) => [
                ...prev.slice(-99),
                {
                  id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                  senderDisplayName,
                  text: safeText,
                  sentAt: parsedSentAt,
                  isLocal: false,
                },
              ]);
            }
          } catch {
            // Ignore malformed data packets
          }
        },
      );

    void (async () => {
      try {
        setConnectionState('connecting');
        setConnectionError(null);
        setMediaError(null);

        await AudioSession.configureAudio({
          android: {
            audioTypeOptions: AndroidAudioTypePresets.communication,
          },
          ios: {
            defaultOutput: 'speaker',
          },
        });
        await AudioSession.startAudioSession();

        const creds = await fetchLiveKitToken(roomId);
        if (cancelled) {
          return;
        }

        await room.connect(creds.livekitUrl, creds.token);
        if (cancelled) {
          await room.disconnect();
          return;
        }

        try {
          await room.localParticipant.setMicrophoneEnabled(true);
          setMicEnabled(true);
        } catch {
          setMicEnabled(false);
          setMediaError(
            'Microphone permission denied — joined room muted. Enable Microphone in system settings to speak.',
          );
        }

        setCameraEnabled(false);
        setConnectionState('connected');
        bump();
      } catch (err) {
        if (!cancelled) {
          setConnectionState('error');
          setConnectionError(redactErrorForUser(err));
        }
      }
    })();

    return () => {
      cancelled = true;
      roomRef.current = null;
      void room.disconnect();
      void AudioSession.stopAudioSession();
    };
  }, [connectAttempt, roomId, userId, validRoomId]);

  // Private Supabase Realtime channel for room membership & anonymous vote-to-kick
  useEffect(() => {
    if (!validRoomId || !userId) {
      return;
    }

    let isMounted = true;
    const channel = supabase
      .channel(`room:${roomId}`, { config: { private: true } })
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
          activeMemberCount: Number(payload.activeMemberCount ?? 3),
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
          void supabase
            .from('room_bans')
            .select('id')
            .eq('room_id', roomId)
            .eq('banned_user_id', userId)
            .maybeSingle()
            .then(({ data: ban }) => {
              if (isMounted && ban) {
                setKickedMessage(
                  'You were removed from this study session by a majority vote.',
                );
                void roomRef.current?.disconnect();
              }
            });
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
  }, [client, roomId, userId, validRoomId]);

  // Auto-resolve expired 30-second votes with jitter to prevent thundering herd
  useEffect(() => {
    if (!activeVote || activeVote.targetUserId === userId) {
      return;
    }
    const msLeft = new Date(activeVote.expiresAt).getTime() - Date.now();
    if (msLeft <= 0) {
      void resolveKickVote(activeVote.voteId).catch(() => undefined);
      return;
    }

    const jitter = Math.floor(Math.random() * 1200) + 300;
    const timer = setTimeout(() => {
      void resolveKickVote(activeVote.voteId).catch(() => undefined);
    }, msLeft + jitter);

    return () => clearTimeout(timer);
  }, [activeVote, userId]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room) {
      return;
    }
    setMediaError(null);
    const next = !micEnabled;
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicEnabled(next);
      setRenderTick((t) => t + 1);
    } catch {
      setMediaError(
        'Unable to toggle microphone. Check app Microphone permission.',
      );
    }
  }, [micEnabled]);

  const toggleCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room || audioOnlyMode) {
      return;
    }
    setMediaError(null);
    const next = !cameraEnabled;
    try {
      await room.localParticipant.setCameraEnabled(next);
      setCameraEnabled(next);
      setRenderTick((t) => t + 1);
    } catch {
      setMediaError('Unable to enable camera. Check app Camera permission.');
    }
  }, [audioOnlyMode, cameraEnabled]);

  const toggleAudioOnlyMode = useCallback(async () => {
    const room = roomRef.current;
    setMediaError(null);
    const next = !audioOnlyMode;
    setAudioOnlyMode(next);

    if (next && room && cameraEnabled) {
      try {
        await room.localParticipant.setCameraEnabled(false);
      } catch {
        // Best-effort camera disable
      }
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

  // Strict non-PII participant view models (display_name + avatar_url only)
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
        isLocal ||
        visibleKeys.size === 0 ||
        visibleKeys.has(participant.identity);
      const isVideoPaused =
        !isLocal && (audioOnlyMode || !isAppActive || !isVisible);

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
  }, [audioOnlyMode, isAppActive, memberProfileMap, renderTick, visibleKeys]);

  return {
    roomDetails,
    roomMembers,
    participants,
    connectionState,
    connectionError,
    mediaError,
    kickedMessage,
    micEnabled,
    cameraEnabled,
    audioOnlyMode,
    activeVote,
    hasVotedOnCurrent,
    chatMessages,
    retryConnect: () => setConnectAttempt((n) => n + 1),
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
