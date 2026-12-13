import {
  handleCorsPreflight,
  isUuid,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import { removeLiveKitParticipant } from '../_shared/livekit.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { broadcastRealtimeEvent } from '../_shared/realtime.ts';
import {
  createAdminSupabaseClient,
  createUserSupabaseClient,
} from '../_shared/supabaseClient.ts';

interface MatchmakePayload {
  action?: 'enqueue' | 'cancel' | 'leave' | 'join';
  roomId?: string;
}

interface MatchmakeRpcResult {
  status: 'matched' | 'waiting';
  room_id: string | null;
  study_niche: string;
  member_count?: number;
  waiting_count?: number;
  needed_count?: number;
  matched_user_ids?: string[];
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return handleCorsPreflight(req);
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, undefined, req);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401, undefined, req);
    }

    const userClient = createUserSupabaseClient(authHeader);
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401, undefined, req);
    }

    const rateLimitRes = await enforceRateLimit(
      user.id,
      'group-study-matchmake',
      10,
      60,
      req,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    const parsedBody = await parseJsonBody<MatchmakePayload>(req);
    if ('errorResponse' in parsedBody) {
      return parsedBody.errorResponse;
    }
    const body = parsedBody.data;
    const action = body.action ?? 'enqueue';
    const adminClient = createAdminSupabaseClient();

    if (action === 'cancel') {
      const { data: cancelledRow } = await adminClient
        .from('matchmaking_queue')
        .update({ status: 'cancelled' })
        .eq('user_id', user.id)
        .eq('status', 'waiting')
        .select('study_niche')
        .maybeSingle();

      if (cancelledRow?.study_niche) {
        const { count } = await adminClient
          .from('matchmaking_queue')
          .select('*', { count: 'exact', head: true })
          .eq('study_niche', cancelledRow.study_niche)
          .eq('status', 'waiting');

        await broadcastRealtimeEvent(
          `matchmaking:${cancelledRow.study_niche}`,
          'queue_updated',
          {
            studyNiche: cancelledRow.study_niche,
            waitingCount: count ?? 0,
            neededCount: 5,
          },
        );
      }

      return jsonResponse({ status: 'cancelled' }, 200, undefined, req);
    }

    if (action === 'join') {
      if (!isUuid(body.roomId)) {
        return jsonResponse({ error: 'Valid roomId is required' }, 400, undefined, req);
      }

      const { data, error: joinError } = await adminClient.rpc(
        'join_open_study_room',
        {
          p_user_id: user.id,
          p_room_id: body.roomId.trim(),
        },
      );

      if (joinError || !data) {
        const msg = joinError?.message ?? 'Unable to join room';
        if (msg.includes('removed') || msg.includes('niche') || msg.includes('private')) {
          return jsonResponse({ error: msg }, 403, undefined, req);
        }
        if (msg.includes('full')) {
          return jsonResponse({ error: msg }, 409, undefined, req);
        }
        if (msg.includes('no longer active')) {
          return jsonResponse({ error: msg }, 404, undefined, req);
        }
        return jsonResponse({ error: 'Unable to join study room' }, 400, undefined, req);
      }

      const result = data as MatchmakeRpcResult;
      await broadcastRealtimeEvent(`room:${body.roomId.trim()}`, 'room_members_changed', {
        roomId: body.roomId.trim(),
      });

      return jsonResponse({
        status: 'matched',
        roomId: result.room_id,
        studyNiche: result.study_niche,
        memberCount: result.member_count ?? 1,
      }, 200, undefined, req);
    }

    if (action === 'leave') {
      if (!isUuid(body.roomId)) {
        return jsonResponse({ error: 'Valid roomId is required' }, 400, undefined, req);
      }
      const roomId = body.roomId.trim();

      const { data: roomRow } = await adminClient
        .from('study_rooms')
        .select('livekit_room_name')
        .eq('id', roomId)
        .maybeSingle();

      const { error: leaveError } = await adminClient.rpc('leave_study_room', {
        p_user_id: user.id,
        p_room_id: roomId,
      });

      if (leaveError) {
        return jsonResponse({ error: 'Unable to leave room' }, 500, undefined, req);
      }

      if (roomRow?.livekit_room_name) {
        try {
          await removeLiveKitParticipant(roomRow.livekit_room_name, user.id);
        } catch (err) {
          console.error(
            '[group-study-matchmake] LiveKit leave cleanup:',
            err instanceof Error ? err.message : 'unknown',
          );
        }
      }

      await broadcastRealtimeEvent(`room:${roomId}`, 'room_members_changed', {
        roomId,
      });

      return jsonResponse({ status: 'left' }, 200, undefined, req);
    }

    if (action !== 'enqueue') {
      return jsonResponse({ error: 'Unsupported action' }, 400, undefined, req);
    }

    // Default action: 'enqueue' (atomic 5-6 person niche matchmaking)
    const { data, error: rpcError } = await adminClient.rpc(
      'matchmake_niche_room',
      { p_user_id: user.id },
    );

    if (rpcError) {
      return jsonResponse(
        {
          error: rpcError.message.includes('Complete your profile')
            ? 'Complete your profile and study niche before joining matchmaking'
            : 'Matchmaking failed',
        },
        400,
        undefined,
        req,
      );
    }

    const result = data as MatchmakeRpcResult;
    const nicheTopic = `matchmaking:${result.study_niche}`;

    if (result.status === 'matched' && result.room_id) {
      await Promise.all([
        broadcastRealtimeEvent(nicheTopic, 'match_found', {
          roomId: result.room_id,
          studyNiche: result.study_niche,
          matchedUserIds: result.matched_user_ids ?? [user.id],
        }),
        broadcastRealtimeEvent(`room:${result.room_id}`, 'room_members_changed', {
          roomId: result.room_id,
        }),
      ]);

      return jsonResponse({
        status: 'matched',
        roomId: result.room_id,
        studyNiche: result.study_niche,
        memberCount: result.member_count ?? 1,
      }, 200, undefined, req);
    }

    await broadcastRealtimeEvent(nicheTopic, 'queue_updated', {
      studyNiche: result.study_niche,
      waitingCount: result.waiting_count ?? 1,
      neededCount: result.needed_count ?? 5,
    });

    return jsonResponse({
      status: 'waiting',
      roomId: null,
      studyNiche: result.study_niche,
      waitingCount: result.waiting_count ?? 1,
      neededCount: result.needed_count ?? 5,
    }, 200, undefined, req);
  } catch (err) {
    console.error(
      '[group-study-matchmake] error:',
      err instanceof Error ? err.message : 'unknown',
    );
    return jsonResponse({ error: 'Internal server error' }, 500, undefined, req);
  }
});
