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
import { getLiveKitEnv } from '../_shared/env.ts';
import { createLiveKitParticipantToken } from '../_shared/livekit.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import {
  createAdminSupabaseClient,
  createUserSupabaseClient,
} from '../_shared/supabaseClient.ts';

interface TokenRequestPayload {
  roomId?: string;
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
    }

    const rateLimitRes = await enforceRateLimit(
      user.id,
      'group-study-token',
      12,
      60,
      req,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    const parsedBody = await parseJsonBody<TokenRequestPayload>(req);
    if ('errorResponse' in parsedBody) {
      return parsedBody.errorResponse;
    }
    const rawRoomId = parsedBody.data.roomId;
    if (!isUuid(rawRoomId)) {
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
    const roomId = rawRoomId.trim();

    const adminClient = createAdminSupabaseClient();

    // 1. Check room exists, is active, and has not expired
    const { data: room, error: roomError } = await adminClient
      .from('study_rooms')
      .select('id, status, livekit_room_name, study_niche, active_until')
      .eq('id', roomId)
      .maybeSingle();

    const nowMs = Date.now();
    const activeUntilMs = room?.active_until
      ? new Date(room.active_until).getTime()
      : null;
    const isExpired = Boolean(activeUntilMs !== null && activeUntilMs <= nowMs);

    if (roomError || !room || room.status !== 'active' || isExpired) {
<<<<<<< HEAD
      return jsonResponse({ error: 'Study room is no longer active' }, 404, undefined, req);
=======
      return jsonResponse(
        { error: 'Study room is no longer active' },
        404,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    // 2. Enforce room_bans: banned users cannot obtain a new LiveKit token
    const { data: ban } = await adminClient
      .from('room_bans')
      .select('id')
      .eq('room_id', roomId)
      .eq('banned_user_id', user.id)
      .maybeSingle();

    if (ban) {
      return jsonResponse(
        { error: 'You have been removed from this study room session' },
        403,
        undefined,
        req,
      );
    }

    // 3. Verify active room membership
    const { data: membership } = await adminClient
      .from('study_room_members')
      .select('user_id')
      .eq('room_id', roomId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!membership) {
<<<<<<< HEAD
      return jsonResponse({ error: 'You are not a member of this room' }, 403, undefined, req);
=======
      return jsonResponse(
        { error: 'You are not a member of this room' },
        403,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    // 4. Fetch ONLY non-PII display_name and avatar_url
    const { data: profile } = await adminClient
      .from('profiles')
      .select('display_name, avatar_url')
      .eq('id', user.id)
      .maybeSingle();

    const displayName = profile?.display_name ?? 'Learner';
    const avatarUrl = profile?.avatar_url ?? null;

    // Bound LiveKit token TTL by remaining room lifetime when active_until is set
    const maxRemainingSec =
      activeUntilMs !== null
        ? Math.max(30, Math.floor((activeUntilMs - nowMs) / 1000))
        : 900;
    const ttlSeconds = Math.min(900, maxRemainingSec);

    const token = await createLiveKitParticipantToken({
      roomName: room.livekit_room_name,
      identity: user.id,
      displayName,
      avatarUrl,
      ttlSeconds,
    });

    const livekitEnv = getLiveKitEnv();

<<<<<<< HEAD
    return jsonResponse({
      token,
      livekitUrl: livekitEnv.livekitUrl,
      roomName: room.livekit_room_name,
    }, 200, undefined, req);
=======
    return jsonResponse(
      {
        token,
        livekitUrl: livekitEnv.livekitUrl,
        roomName: room.livekit_room_name,
        ttlSeconds,
      },
      200,
      undefined,
      req,
    );
>>>>>>> 66acf41 (4th commit)
  } catch (err) {
    console.error(
      '[group-study-token] error:',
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
