import {
<<<<<<< HEAD
  handleCorsPreflight,
=======
>>>>>>> 66acf41 (4th commit)
  isUuid,
  jsonResponse,
  parseJsonBody,
  preflightResponse,
} from '../_shared/cors.ts';
import { removeLiveKitParticipant } from '../_shared/livekit.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { broadcastRealtimeEvent } from '../_shared/realtime.ts';
import {
  createAdminSupabaseClient,
  createUserSupabaseClient,
} from '../_shared/supabaseClient.ts';

interface MatchmakePayload {
  action?: 'enqueue' | 'cancel' | 'leave' | 'join' | 'heartbeat';
  roomId?: string;
}

interface MatchmakeRpcResult {
  status: 'matched' | 'waiting';
  room_id: string | null;
  created_new_room?: boolean;
  study_niche: string;
  member_count?: number;
  waiting_count?: number;
  needed_count?: number;
}

interface OpenRoomSnapshot {
  exists: boolean;
  roomId: string;
  studyNiche: string;
  title: string;
  isPrivate: boolean;
  hostId: string | null;
  hostDisplayName: string;
  memberCount: number;
  maxParticipants: number;
  livekitRoomName: string | null;
}

async function fetchRoomSnapshot(
  adminClient: ReturnType<typeof createAdminSupabaseClient>,
  roomId: string,
  fallbackNiche = 'Other',
  fallbackMemberCount = 0,
): Promise<OpenRoomSnapshot> {
  const [roomRes, countRes] = await Promise.all([
    adminClient
      .from('study_rooms')
      .select(
        'id, title, study_niche, is_private, host_id, max_participants, livekit_room_name',
      )
      .eq('id', roomId)
      .maybeSingle(),
    adminClient
      .from('study_room_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('room_id', roomId),
  ]);

  const roomRow = roomRes.data;
  const studyNiche = roomRow?.study_niche ?? fallbackNiche;
  const hostId = roomRow?.host_id ?? null;
  const memberCount = countRes.count ?? fallbackMemberCount;

  let hostDisplayName = 'Study Peer';
  if (hostId && memberCount > 0) {
    const { data: profileRow } = await adminClient
      .from('public_profiles')
      .select('display_name')
      .eq('id', hostId)
      .maybeSingle();
    if (profileRow?.display_name?.trim()) {
      hostDisplayName = profileRow.display_name.trim();
    }
  }

  return {
    exists: Boolean(roomRow),
    roomId,
    studyNiche,
    title: roomRow?.title ?? `${studyNiche} Study Room`,
    isPrivate: Boolean(roomRow?.is_private),
    hostId,
    hostDisplayName,
    memberCount,
    maxParticipants: roomRow?.max_participants ?? 6,
    livekitRoomName: roomRow?.livekit_room_name ?? null,
  };
}

async function publishOpenRoomsUpdated(
  snapshot: OpenRoomSnapshot,
  reason: 'room_created' | 'member_joined' | 'member_left',
  createdNewRoom = false,
): Promise<void> {
  if (!snapshot.exists || snapshot.isPrivate) {
    return;
  }

  // Strictly non-PII payload on the niche's public Realtime broadcast topic
  await broadcastRealtimeEvent(
    `matchmaking:${snapshot.studyNiche}`,
    'open_rooms_updated',
    {
      roomId: snapshot.roomId,
      study_niche: snapshot.studyNiche,
      title: snapshot.title,
      hostDisplayName: snapshot.hostDisplayName,
      memberCount: snapshot.memberCount,
      maxParticipants: snapshot.maxParticipants,
      createdNewRoom,
      reason,
    },
  );
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
<<<<<<< HEAD
    return handleCorsPreflight(req);
=======
    return preflightResponse(req);
>>>>>>> 66acf41 (4th commit)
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
<<<<<<< HEAD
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
=======
>>>>>>> 66acf41 (4th commit)
    }

    const parsedBody = await parseJsonBody<MatchmakePayload>(req);
    if ('errorResponse' in parsedBody) {
      return parsedBody.errorResponse;
    }
    const body = parsedBody.data;
    const action = body.action ?? 'enqueue';

    const rateLimitRes = await enforceRateLimit(
      user.id,
      action === 'heartbeat'
        ? 'group-study-heartbeat'
        : 'group-study-matchmake',
      action === 'heartbeat' ? 20 : 12,
      60,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    const adminClient = createAdminSupabaseClient();

    if (action === 'heartbeat') {
      const { data: hbData, error: hbError } = await adminClient.rpc(
        'heartbeat_matchmaking_queue',
        { p_user_id: user.id },
      );
      if (hbError || !hbData) {
        return jsonResponse({ error: 'Heartbeat failed' }, 500, undefined, req);
      }
      const hb = hbData as {
        status: 'idle' | 'waiting' | 'matched' | 'cancelled';
        study_niche?: string;
        matched_room_id?: string | null;
        waiting_count?: number;
      };
      return jsonResponse(
        {
          status: hb.status,
          studyNiche: hb.study_niche ?? null,
          matchedRoomId: hb.matched_room_id ?? null,
          waitingCount: hb.waiting_count ?? 0,
        },
        200,
        undefined,
        req,
      );
    }

    if (action === 'cancel') {
      const { data: existingQueue } = await adminClient
        .from('matchmaking_queue')
        .select('status, study_niche, matched_room_id')
        .eq('user_id', user.id)
        .maybeSingle();

      // Handle race where user was just matched right before tapping cancel
      if (existingQueue?.status === 'matched' && existingQueue.matched_room_id) {
        const matchedRoomId = existingQueue.matched_room_id;
        const preLeaveSnapshot = await fetchRoomSnapshot(
          adminClient,
          matchedRoomId,
          existingQueue.study_niche ?? 'Other',
        );

        await adminClient.rpc('leave_study_room', {
          p_user_id: user.id,
          p_room_id: matchedRoomId,
        });

        if (preLeaveSnapshot.livekitRoomName) {
          await removeLiveKitParticipant(
            preLeaveSnapshot.livekitRoomName,
            user.id,
          ).catch(() => undefined);
        }

        const postLeaveSnapshot = await fetchRoomSnapshot(
          adminClient,
          matchedRoomId,
          preLeaveSnapshot.studyNiche,
          0,
        );

        await Promise.all([
          broadcastRealtimeEvent(
            `room:${matchedRoomId}`,
            'room_members_changed',
            { roomId: matchedRoomId },
          ),
          publishOpenRoomsUpdated(postLeaveSnapshot, 'member_left', false),
        ]);

        return jsonResponse({ status: 'cancelled' }, 200, undefined, req);
      }

      const { data: cancelledRow } = await adminClient
        .from('matchmaking_queue')
        .update({ status: 'cancelled' })
        .eq('user_id', user.id)
        .eq('status', 'waiting')
        .select('study_niche')
        .maybeSingle();

      if (cancelledRow?.study_niche) {
        const twoMinsAgoIso = new Date(Date.now() - 120_000).toISOString();
        const { count } = await adminClient
          .from('matchmaking_queue')
          .select('*', { count: 'exact', head: true })
          .eq('study_niche', cancelledRow.study_niche)
          .eq('status', 'waiting')
          .gte('last_heartbeat_at', twoMinsAgoIso);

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
<<<<<<< HEAD
        return jsonResponse({ error: 'Valid roomId is required' }, 400, undefined, req);
=======
        return jsonResponse(
          { error: 'Valid roomId is required' },
          400,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }
      const roomId = body.roomId.trim();

      const { data, error: joinError } = await adminClient.rpc(
        'join_open_study_room',
        {
          p_user_id: user.id,
          p_room_id: roomId,
        },
      );

      if (joinError || !data) {
        const msg = joinError?.message ?? 'Unable to join room';
<<<<<<< HEAD
        if (msg.includes('removed') || msg.includes('niche') || msg.includes('private')) {
=======
        if (
          msg.includes('removed') ||
          msg.includes('niche') ||
          msg.includes('private')
        ) {
>>>>>>> 66acf41 (4th commit)
          return jsonResponse({ error: msg }, 403, undefined, req);
        }
        if (msg.includes('full')) {
          return jsonResponse({ error: msg }, 409, undefined, req);
        }
        if (msg.includes('no longer active')) {
          return jsonResponse({ error: msg }, 404, undefined, req);
        }
<<<<<<< HEAD
        return jsonResponse({ error: 'Unable to join study room' }, 400, undefined, req);
=======
        return jsonResponse(
          { error: 'Unable to join study room' },
          400,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }

      const result = data as MatchmakeRpcResult;
      const snapshot = await fetchRoomSnapshot(
        adminClient,
        roomId,
        result.study_niche,
        result.member_count ?? 1,
      );

<<<<<<< HEAD
      return jsonResponse({
        status: 'matched',
        roomId: result.room_id,
        studyNiche: result.study_niche,
        memberCount: result.member_count ?? 1,
      }, 200, undefined, req);
=======
      await Promise.all([
        broadcastRealtimeEvent(`room:${roomId}`, 'room_members_changed', {
          roomId,
        }),
        publishOpenRoomsUpdated(snapshot, 'member_joined', false),
      ]);

      return jsonResponse(
        {
          status: 'matched',
          roomId: snapshot.roomId,
          createdNewRoom: false,
          studyNiche: snapshot.studyNiche,
          study_niche: snapshot.studyNiche,
          title: snapshot.title,
          memberCount: snapshot.memberCount,
          maxParticipants: snapshot.maxParticipants,
        },
        200,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    if (action === 'leave') {
      if (!isUuid(body.roomId)) {
<<<<<<< HEAD
        return jsonResponse({ error: 'Valid roomId is required' }, 400, undefined, req);
=======
        return jsonResponse(
          { error: 'Valid roomId is required' },
          400,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }
      const roomId = body.roomId.trim();
      const preLeaveSnapshot = await fetchRoomSnapshot(adminClient, roomId);

      const { error: leaveError } = await adminClient.rpc('leave_study_room', {
        p_user_id: user.id,
        p_room_id: roomId,
      });

      if (leaveError) {
<<<<<<< HEAD
        return jsonResponse({ error: 'Unable to leave room' }, 500, undefined, req);
=======
        return jsonResponse(
          { error: 'Unable to leave room' },
          500,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }

      if (preLeaveSnapshot.livekitRoomName) {
        try {
          await removeLiveKitParticipant(
            preLeaveSnapshot.livekitRoomName,
            user.id,
          );
        } catch (err) {
          console.error(
            '[group-study-matchmake] LiveKit leave cleanup:',
            err instanceof Error ? err.message : 'unknown',
          );
        }
      }

      const postLeaveSnapshot = await fetchRoomSnapshot(
        adminClient,
        roomId,
        preLeaveSnapshot.studyNiche,
        0,
      );

<<<<<<< HEAD
=======
      await Promise.all([
        broadcastRealtimeEvent(`room:${roomId}`, 'room_members_changed', {
          roomId,
        }),
        publishOpenRoomsUpdated(postLeaveSnapshot, 'member_left', false),
      ]);

>>>>>>> 66acf41 (4th commit)
      return jsonResponse({ status: 'left' }, 200, undefined, req);
    }

    if (action !== 'enqueue') {
<<<<<<< HEAD
      return jsonResponse({ error: 'Unsupported action' }, 400, undefined, req);
=======
      return jsonResponse(
        { error: 'Unsupported action' },
        400,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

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

    if (result.status === 'matched' && result.room_id) {
      const snapshot = await fetchRoomSnapshot(
        adminClient,
        result.room_id,
        result.study_niche,
        result.member_count ?? 1,
      );
      const createdNewRoom =
        typeof result.created_new_room === 'boolean'
          ? result.created_new_room
          : Boolean(snapshot.hostId === user.id && snapshot.memberCount <= 1);
      const nicheTopic = `matchmaking:${snapshot.studyNiche}`;

      // Never leak user IDs or emails on broadcast; publish non-PII room updates only.
      await Promise.all([
        broadcastRealtimeEvent(nicheTopic, 'match_found', {
          roomId: snapshot.roomId,
          studyNiche: snapshot.studyNiche,
          matched: true,
        }),
        broadcastRealtimeEvent(`room:${snapshot.roomId}`, 'room_members_changed', {
          roomId: snapshot.roomId,
        }),
        publishOpenRoomsUpdated(
          snapshot,
          createdNewRoom ? 'room_created' : 'member_joined',
          createdNewRoom,
        ),
      ]);

<<<<<<< HEAD
      return jsonResponse({
        status: 'matched',
        roomId: result.room_id,
        studyNiche: result.study_niche,
        memberCount: result.member_count ?? 1,
      }, 200, undefined, req);
=======
      return jsonResponse(
        {
          status: 'matched',
          roomId: snapshot.roomId,
          createdNewRoom,
          studyNiche: snapshot.studyNiche,
          study_niche: snapshot.studyNiche,
          title: snapshot.title,
          memberCount: snapshot.memberCount,
          maxParticipants: snapshot.maxParticipants,
        },
        200,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    const nicheTopic = `matchmaking:${result.study_niche}`;
    await broadcastRealtimeEvent(nicheTopic, 'queue_updated', {
      studyNiche: result.study_niche,
      waitingCount: result.waiting_count ?? 1,
      neededCount: result.needed_count ?? 5,
    });

<<<<<<< HEAD
    return jsonResponse({
      status: 'waiting',
      roomId: null,
      studyNiche: result.study_niche,
      waitingCount: result.waiting_count ?? 1,
      neededCount: result.needed_count ?? 5,
    }, 200, undefined, req);
=======
    return jsonResponse(
      {
        status: 'waiting',
        roomId: null,
        createdNewRoom: false,
        studyNiche: result.study_niche,
        study_niche: result.study_niche,
        waitingCount: result.waiting_count ?? 1,
        neededCount: result.needed_count ?? 5,
      },
      200,
      undefined,
      req,
    );
>>>>>>> 66acf41 (4th commit)
  } catch (err) {
    console.error(
      '[group-study-matchmake] error:',
      err instanceof Error ? err.message : 'unknown',
    );
<<<<<<< HEAD
    return jsonResponse({ error: 'Internal server error' }, 500, undefined, req);
=======
    return jsonResponse(
      { error: 'Internal server error' },
      500,
      undefined,
      req,
    );
>>>>>>> 66acf41 (4th commit)
  }
});
