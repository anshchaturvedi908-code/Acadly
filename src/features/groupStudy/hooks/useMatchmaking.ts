import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { queryKeys, supabase } from '@shared/api';
import type { StudyNiche } from '@shared/security';

import {
  cancelMatchmaking,
  enqueueMatchmaking,
  fetchActiveRoomsByNiche,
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

export function useJoinOpenRoom(userId: string | null, niche?: StudyNiche | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (roomId: string) => joinOpenStudyRoom(roomId, userId!),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: queryKeys.groupStudy.rooms(niche ?? undefined),
      });
    },
  });
}

/**
 * Coordinates niche-based 5-6 person matchmaking via Supabase Edge Functions
 * and Realtime Broadcast + Postgres Changes fallback.
 */
export function useMatchmaking(
  userId: string | null,
  studyNiche: StudyNiche | null | undefined,
  onMatched: (roomId: string) => void,
) {
  const client = useQueryClient();
  const [state, setState] = useState<MatchmakingState>({
    status: 'idle',
    waitingCount: 0,
    neededCount: 5,
    matchedRoomId: null,
    error: null,
  });

  useEffect(() => {
    if (!userId || !studyNiche || state.status !== 'waiting') {
      return;
    }

    let isMounted = true;
    const channel = supabase
      .channel(`matchmaking:${studyNiche}`)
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
          setState({
            status: 'matched',
            waitingCount: 0,
            neededCount: 5,
            matchedRoomId: roomId,
            error: null,
          });
          void client.invalidateQueries({
            queryKey: queryKeys.groupStudy.rooms(studyNiche),
          });
          onMatched(roomId);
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
            const roomId = row.matched_room_id;
            setState({
              status: 'matched',
              waitingCount: 0,
              neededCount: 5,
              matchedRoomId: roomId,
              error: null,
            });
            onMatched(roomId);
          }
        },
      )
      .subscribe();

    return () => {
      isMounted = false;
      void channel.unsubscribe().then(() => supabase.removeChannel(channel));
    };
  }, [client, onMatched, state.status, studyNiche, userId]);

  const startMutation = useMutation({
    mutationFn: enqueueMatchmaking,
    onMutate: () => {
      setState((prev) => ({ ...prev, error: null }));
    },
    onSuccess: (res) => {
      if (res.status === 'matched') {
        setState({
          status: 'matched',
          waitingCount: 0,
          neededCount: 5,
          matchedRoomId: res.roomId,
          error: null,
        });
        void client.invalidateQueries({
          queryKey: queryKeys.groupStudy.rooms(studyNiche ?? undefined),
        });
        onMatched(res.roomId);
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
        error: err instanceof Error ? err.message : 'Unable to start matchmaking',
      }));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: cancelMatchmaking,
    onSettled: () => {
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
    resetMatchState: () =>
      setState({
        status: 'idle',
        waitingCount: 0,
        neededCount: 5,
        matchedRoomId: null,
        error: null,
      }),
  };
}
