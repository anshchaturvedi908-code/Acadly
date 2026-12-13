import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { queryKeys, supabase } from '@shared/api';
import { redactErrorForUser, type StudyNiche } from '@shared/security';

import {
  cancelMatchmaking,
  enqueueMatchmaking,
  fetchActiveRoomsByNiche,
  fetchMyQueueStatus,
  joinOpenStudyRoom,
} from '../api/groupStudyApi';

export interface MatchmakingState {
  status: 'idle' | 'waiting' | 'matched';
  waitingCount: number;
  neededCount: number;
  matchedRoomId: string | null;
  error: string | null;
}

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
 * Coordinates niche-based 5-6 person matchmaking via Supabase Edge Functions,
 * initial queue state hydration, and Realtime Broadcast + Postgres Changes.
 */
export function useMatchmaking(
  userId: string | null,
  studyNiche: StudyNiche | null | undefined,
  onMatched: (roomId: string) => void,
) {
  const client = useQueryClient();
  const lastMatchedRoomRef = useRef<string | null>(null);
  const [state, setState] = useState<MatchmakingState>({
    status: 'idle',
    waitingCount: 0,
    neededCount: 5,
    matchedRoomId: null,
    error: null,
  });

  const completeMatch = useCallback(
    (roomId: string) => {
      if (lastMatchedRoomRef.current === roomId) {
        return;
      }
      lastMatchedRoomRef.current = roomId;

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
    [client, onMatched, studyNiche],
  );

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
      if (q.status === 'waiting') {
        setState((prev) =>
          prev.status === 'idle'
            ? {
                ...prev,
                status: 'waiting',
                waitingCount: Math.max(prev.waitingCount, 1),
              }
            : prev,
        );
      }
    });

    return () => {
      isMounted = false;
    };
  }, [studyNiche, userId]);

  useEffect(() => {
    if (!userId || !studyNiche || state.status !== 'waiting') {
      return;
    }

    let isMounted = true;
    const channel = supabase
      .channel(`matchmaking:${studyNiche}`, { config: { private: true } })
      .on('broadcast', { event: 'queue_updated' }, ({ payload }) => {
        if (!isMounted) {
          return;
        }
        const nextWaiting = Number(payload?.waitingCount ?? 1);
        const nextNeeded = Number(payload?.neededCount ?? 5);
        setState((prev) => ({
          ...prev,
          waitingCount: nextWaiting,
          neededCount: nextNeeded,
        }));
      })
      .on('broadcast', { event: 'match_found' }, ({ payload }) => {
        if (!isMounted) {
          return;
        }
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
      })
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
          }
        },
      )
      .subscribe((status) => {
        // Re-check queue state right after subscription connects to eliminate
        // any match events missed during the WebSocket handshake window.
        if (status === 'SUBSCRIBED' && isMounted) {
          void fetchMyQueueStatus(userId).then((q) => {
            if (isMounted && q.status === 'matched' && q.matchedRoomId) {
              completeMatch(q.matchedRoomId);
            }
          });
        }
      });

    return () => {
      isMounted = false;
      void channel.unsubscribe().then(() => supabase.removeChannel(channel));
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

  return {
    ...state,
    isStarting: startMutation.isPending,
    isCancelling: cancelMutation.isPending,
    startMatchmaking: () => startMutation.mutate(),
    cancelMatchmaking: () => cancelMutation.mutate(),
    resetMatchState: () => {
      lastMatchedRoomRef.current = null;
      setState({
        status: 'idle',
        waitingCount: 0,
        neededCount: 5,
        matchedRoomId: null,
        error: null,
      });
    },
  };
}
