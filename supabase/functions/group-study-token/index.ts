import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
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
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const userClient = createUserSupabaseClient(authHeader);
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const rateLimitRes = await enforceRateLimit(
      user.id,
      'group-study-token',
      12,
      60,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    const body = (await req.json()) as TokenRequestPayload;
    const roomId = body.roomId?.trim();
    if (!roomId) {
      return jsonResponse({ error: 'roomId is required' }, 400);
    }

    const adminClient = createAdminSupabaseClient();

    // 1. Check room exists and is active
    const { data: room, error: roomError } = await adminClient
      .from('study_rooms')
      .select('id, status, livekit_room_name, study_niche')
      .eq('id', roomId)
      .maybeSingle();

    if (roomError || !room || room.status !== 'active') {
      return jsonResponse({ error: 'Study room is no longer active' }, 404);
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
      return jsonResponse({ error: 'You are not a member of this room' }, 403);
    }

    // 4. Fetch ONLY non-PII display_name and avatar_url
    const { data: profile } = await adminClient
      .from('profiles')
      .select('display_name, avatar_url')
      .eq('id', user.id)
      .maybeSingle();

    const displayName = profile?.display_name ?? 'Learner';
    const avatarUrl = profile?.avatar_url ?? null;

    const token = await createLiveKitParticipantToken({
      roomName: room.livekit_room_name,
      identity: user.id,
      displayName,
      avatarUrl,
      ttlSeconds: 900,
    });

    const livekitEnv = getLiveKitEnv();

    return jsonResponse({
      token,
      livekitUrl: livekitEnv.livekitUrl,
      roomName: room.livekit_room_name,
    });
  } catch (err) {
    console.error(
      '[group-study-token] error:',
      err instanceof Error ? err.message : 'unknown',
    );
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
});
