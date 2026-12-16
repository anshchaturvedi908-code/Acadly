import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { queryKeys, supabase } from '@shared/api';
import {
  isValidUuid,
  redactErrorForUser,
  sanitizePlainText,
  type StudyNiche,
} from '@shared/security';

import {
  cancelMatchmaking,
  enqueueMatchmaking,
  fetchActiveRoomsByNiche,
  fetchMyQueueStatus,
  fetchRoomDetails,
  joinOpenStudyRoom,
  sendMatchmakingHeartbeat,
} from '../api/groupStudyApi';
import type { OpenRoomUpdateAlert } from '../types';

export interface MatchmakingState {
  status: 'idle' | 'waiting' | 'matched';
  waitingCount: number;
  neededCount: number;
  matchedRoomId: string | null;
  error: string | null;
}

const OPEN_ROOM_ALERT_TTL_MS = 15_000;

export function useOpenRoomsByNiche(niche: StudyNiche | null | undefined) {
  return useQuery({
    queryKey: queryKeys.groupStudy.rooms(niche ?? undefined),
    queryFn: () => fetchActiveRoomsByNiche(niche!),
    enabled: Boolean(niche),
    staleTime: 15_000,
  });
}

export function useJoinOpenRoom(
  _userId: string | null,
  niche?: StudyNiche | null,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (roomId: string) => joinOpenStudyRoom(roomId),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: queryKeys.groupStudy.rooms(niche ?? undefined),
      });
    },
  });
}

/**
 * Coordinates niche-based immediate room matchmaking via Supabase Edge
 * Functions, live Open Tables Realtime sync, queue hydration, and clean
 * listener teardown.
 */
export function useMatchmaking(
  userId: string | null,
  studyNiche: StudyNiche | null | undefined,
  onMatched: (roomId: string) => void,
) {
  const client = useQueryClient();
  const lastMatchedRoomRef = useRef<string | null>(null);
  const ownCreatedRoomIdsRef = useRef<Set<string>>(new Set());
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [state, setState] = useState<MatchmakingState>({
    status: 'idle',
    waitingCount: 0,
    neededCount: 5,
    matchedRoomId: null,
    error: null,
  });
  const [latestOpenRoomAlert, setLatestOpenRoomAlert] =
    useState<OpenRoomUpdateAlert | null>(null);

  const dismissOpenRoomAlert = useCallback(() => {
    if (alertTimerRef.current) {
      clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }
    setLatestOpenRoomAlert(null);
  }, []);

  const showOpenRoomAlert = useCallback((alert: OpenRoomUpdateAlert) => {
    if (alertTimerRef.current) {
      clearTimeout(alertTimerRef.current);
    }
    setLatestOpenRoomAlert(alert);
    alertTimerRef.current = setTimeout(() => {
      setLatestOpenRoomAlert((current) =>
        current?.roomId === alert.roomId ? null : current,
      );
      alertTimerRef.current = null;
    }, OPEN_ROOM_ALERT_TTL_MS);
  }, []);

  const completeMatch = useCallback(
    (roomId: string) => {
      if (lastMatchedRoomRef.current === roomId) {
        return;
      }
      lastMatchedRoomRef.current = roomId;
      dismissOpenRoomAlert();

      setState({
        status: 'matched',
        waitingCount: 0,
        neededCount: 5,
        matchedRoomId: roomId,
        error: null,
      });
      void client.invalidateQueries({
        queryKey: queryKeys.groupStudy.rooms(studyNiche ?? undefined),
      });
      onMatched(roomId);
    },
    [client, dismissOpenRoomAlert, onMatched, studyNiche],
  );

  useEffect(() => {
    ownCreatedRoomIdsRef.current.clear();
    dismissOpenRoomAlert();
  }, [dismissOpenRoomAlert, studyNiche, userId]);

  // Hydrate existing queue state on mount in case the user returned after navigating away
  useEffect(() => {
    if (!userId || !studyNiche) {
      return;
    }

    let isMounted = true;
    void fetchMyQueueStatus(userId).then((q) => {
      if (!isMounted) {
        return;
      }
      if (q.status === 'matched' && q.matchedRoomId) {
        completeMatch(q.matchedRoomId);
        return;
      }
      if (q.status === 'waiting') {
        void sendMatchmakingHeartbeat()
          .then((hb) => {
            if (!isMounted) {
              return;
            }
            if (hb.status === 'matched' && hb.matchedRoomId) {
              completeMatch(hb.matchedRoomId);
              return;
            }
            if (hb.status === 'waiting') {
              setState((prev) =>
                prev.status === 'idle'
                  ? {
                      ...prev,
                      status: 'waiting',
                      waitingCount: Math.max(hb.waitingCount, 1),
                    }
                  : prev,
              );
            }
          })
          .catch(() => {
            if (!isMounted) {
              return;
            }
            setState((prev) =>
              prev.status === 'idle'
                ? {
                    ...prev,
                    status: 'waiting',
                    waitingCount: Math.max(prev.waitingCount, 1),
                  }
                : prev,
            );
          });
      }
    });

    return () => {
      isMounted = false;
    };
  }, [completeMatch, studyNiche, userId]);

  // Stay subscribed to niche open-room updates, study room changes, and queue transitions
  useEffect(() => {
    if (!userId || !studyNiche) {
      return;
    }

    let isMounted = true;
    const channel = supabase
<<<<<<< HEAD
      .channel(`matchmaking:${studyNiche}`, { config: { private: true } })
=======
      .channel(`matchmaking:${studyNiche}`)
      .on('broadcast', { event: 'open_rooms_updated' }, ({ payload }) => {
        if (!isMounted) {
          return;
        }
        void client.invalidateQueries({
          queryKey: queryKeys.groupStudy.rooms(studyNiche),
        });

        const rawPayload = (payload ?? {}) as Record<string, unknown>;
        const roomId =
          typeof rawPayload.roomId === 'string' && isValidUuid(rawPayload.roomId)
            ? rawPayload.roomId.trim()
            : null;
        if (!roomId) {
          return;
        }

        const memberCount = Number(rawPayload.memberCount ?? 0);
        const maxParticipants = Number(rawPayload.maxParticipants ?? 6);
        const reason =
          typeof rawPayload.reason === 'string' ? rawPayload.reason : '';
        const createdNewRoom = Boolean(rawPayload.createdNewRoom);

        if (memberCount <= 0 || memberCount >= maxParticipants) {
          setLatestOpenRoomAlert((current) =>
            current?.roomId === roomId ? null : current,
          );
          return;
        }

        if (
          createdNewRoom &&
          !ownCreatedRoomIdsRef.current.has(roomId) &&
          lastMatchedRoomRef.current !== roomId
        ) {
          const fallbackHostName = sanitizePlainText(
            String(rawPayload.hostDisplayName ?? ''),
            50,
          );
          const fallbackTitle = sanitizePlainText(
            String(rawPayload.title ?? ''),
            80,
          );

          // Confirm host identity via RLS study_rooms read so the creator
          // is never notified of their own room (broadcast stays PII-free).
          void fetchRoomDetails(roomId)
            .then((room) => {
              if (
                !isMounted ||
                !room ||
                room.status !== 'active' ||
                room.is_private ||
                room.host_id === userId ||
                ownCreatedRoomIdsRef.current.has(roomId) ||
                lastMatchedRoomRef.current === roomId
              ) {
                return;
              }
              showOpenRoomAlert({
                roomId,
                studyNiche,
                title:
                  sanitizePlainText(room.title, 80) ||
                  fallbackTitle ||
                  `${studyNiche} Study Room`,
                hostDisplayName: fallbackHostName || 'Study Peer',
                memberCount: Math.max(1, memberCount),
                maxParticipants: room.max_participants || maxParticipants,
              });
            })
            .catch(() => undefined);
        } else if (reason === 'member_joined') {
          setLatestOpenRoomAlert((current) =>
            current?.roomId === roomId
              ? { ...current, memberCount }
              : current,
          );
        }
      })
>>>>>>> 66acf41 (4th commit)
      .on('broadcast', { event: 'queue_updated' }, ({ payload }) => {
        if (!isMounted) {
          return;
        }
        const nextWaiting = Number(payload?.waitingCount ?? 1);
        const nextNeeded = Number(payload?.neededCount ?? 5);
        setState((prev) =>
          prev.status === 'waiting'
            ? {
                ...prev,
                waitingCount: nextWaiting,
                neededCount: nextNeeded,
              }
            : prev,
        );
      })
      .on('broadcast', { event: 'match_found' }, () => {
        if (!isMounted) {
          return;
        }
<<<<<<< HEAD
        const matchedIds = Array.isArray(payload?.matchedUserIds)
          ? (payload.matchedUserIds as string[])
          : [];
        const roomId = typeof payload?.roomId === 'string' ? payload.roomId : null;

        if (roomId && matchedIds.includes(userId)) {
          // Verify authoritative server queue assignment before navigating
          void fetchMyQueueStatus(userId).then((q) => {
            if (isMounted && q.status === 'matched' && q.matchedRoomId) {
              completeMatch(q.matchedRoomId);
            }
          });
        }
=======
        // `match_found` broadcasts stay PII-free (no user IDs); verify via RLS queue lookup.
        void fetchMyQueueStatus(userId).then((q) => {
          if (isMounted && q.status === 'matched' && q.matchedRoomId) {
            completeMatch(q.matchedRoomId);
          }
        });
>>>>>>> 66acf41 (4th commit)
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'study_rooms',
          filter: `study_niche=eq.${studyNiche}`,
        },
        () => {
          if (!isMounted) {
            return;
          }
          void client.invalidateQueries({
            queryKey: queryKeys.groupStudy.rooms(studyNiche),
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'study_room_members',
        },
        () => {
          if (!isMounted) {
            return;
          }
          void client.invalidateQueries({
            queryKey: queryKeys.groupStudy.rooms(studyNiche),
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'matchmaking_queue',
          filter: `user_id=eq.${userId}`,
        },
        (change) => {
          if (!isMounted) {
            return;
          }
          const row = change.new as {
            status?: string;
            matched_room_id?: string | null;
          };
          if (row.status === 'matched' && row.matched_room_id) {
            completeMatch(row.matched_room_id);
          } else if (row.status === 'cancelled' || row.status === 'idle') {
            lastMatchedRoomRef.current = null;
            setState({
              status: 'idle',
              waitingCount: 0,
              neededCount: 5,
              matchedRoomId: null,
              error: null,
            });
          }
        },
      )
      .subscribe((status) => {
        // Re-check queue state right after subscription connects to eliminate
        // any match or cancellation events missed during the WebSocket handshake window.
        if (status === 'SUBSCRIBED' && isMounted) {
          void fetchMyQueueStatus(userId).then((q) => {
            if (!isMounted) {
              return;
            }
            if (q.status === 'matched' && q.matchedRoomId) {
              completeMatch(q.matchedRoomId);
            } else if (q.status === 'cancelled' || q.status === 'idle') {
              lastMatchedRoomRef.current = null;
              setState({
                status: 'idle',
                waitingCount: 0,
                neededCount: 5,
                matchedRoomId: null,
                error: null,
              });
            }
          });
        }
      });

    return () => {
      isMounted = false;
      dismissOpenRoomAlert();
      void channel.unsubscribe().then(() => supabase.removeChannel(channel));
    };
  }, [
    client,
    completeMatch,
    dismissOpenRoomAlert,
    showOpenRoomAlert,
    studyNiche,
    userId,
  ]);

  // Keep server-side 2-minute queue liveness alive only while waiting
  useEffect(() => {
    if (!userId || !studyNiche || state.status !== 'waiting') {
      return;
    }

    let isMounted = true;
    const heartbeatInterval = setInterval(() => {
      void sendMatchmakingHeartbeat()
        .then((hb) => {
          if (!isMounted) {
            return;
          }
          if (hb.status === 'matched' && hb.matchedRoomId) {
            completeMatch(hb.matchedRoomId);
            return;
          }
          if (hb.status === 'waiting') {
            setState((prev) => ({
              ...prev,
              waitingCount: Math.max(hb.waitingCount, 1),
            }));
          } else if (hb.status === 'cancelled' || hb.status === 'idle') {
            lastMatchedRoomRef.current = null;
            setState({
              status: 'idle',
              waitingCount: 0,
              neededCount: 5,
              matchedRoomId: null,
              error: null,
            });
          }
        })
        .catch(() => {
          // Transient offline hiccups are retried on the next heartbeat interval
        });
    }, 25_000);

    return () => {
      isMounted = false;
      clearInterval(heartbeatInterval);
    };
  }, [completeMatch, state.status, studyNiche, userId]);

  const startMutation = useMutation({
    mutationFn: enqueueMatchmaking,
    onMutate: () => {
      lastMatchedRoomRef.current = null;
      setState((prev) => ({ ...prev, error: null }));
    },
    onSuccess: (res) => {
      if (res.status === 'matched') {
        if (res.createdNewRoom) {
          ownCreatedRoomIdsRef.current.add(res.roomId);
        }
        completeMatch(res.roomId);
      } else {
        setState({
          status: 'waiting',
          waitingCount: res.waitingCount,
          neededCount: res.neededCount,
          matchedRoomId: null,
          error: null,
        });
      }
    },
    onError: (err) => {
      setState((prev) => ({
        ...prev,
        status: 'idle',
        error: redactErrorForUser(err),
      }));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: cancelMatchmaking,
    onSettled: () => {
      lastMatchedRoomRef.current = null;
      setState({
        status: 'idle',
        waitingCount: 0,
        neededCount: 5,
        matchedRoomId: null,
        error: null,
      });
    },
  });

  const resetMatchState = useCallback(() => {
    lastMatchedRoomRef.current = null;
    setState({
      status: 'idle',
      waitingCount: 0,
      neededCount: 5,
      matchedRoomId: null,
      error: null,
    });
  }, []);

  const syncQueueState = useCallback(() => {
    if (!userId) {
      return;
    }
    void fetchMyQueueStatus(userId).then((q) => {
      if (q.status === 'cancelled' || q.status === 'idle') {
        resetMatchState();
      }
    });
  }, [resetMatchState, userId]);

  return {
    ...state,
    latestOpenRoomAlert,
    dismissOpenRoomAlert,
    syncQueueState,
    isStarting: startMutation.isPending,
    isCancelling: cancelMutation.isPending,
    startMatchmaking: () => startMutation.mutate(),
    cancelMatchmaking: () => cancelMutation.mutate(),
    resetMatchState,
  };
}
