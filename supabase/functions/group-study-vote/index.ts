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

type VotePayload =
  | { action: 'initiate'; roomId: string; targetUserId: string }
  | { action: 'cast'; voteId: string; choice: 'yes' | 'no' }
  | { action: 'resolve'; voteId: string };

const VOTE_DURATION_MS = 30_000;

interface InitiateVoteRpcResult {
  vote_id: string;
  room_id: string;
  target_user_id: string;
  status: 'open';
  yes_count: number;
  active_member_count: number;
  expires_at: string;
}

interface CastVoteRpcResult {
  vote_id: string;
  room_id: string;
  target_user_id: string;
  status: 'open' | 'passed' | 'expired';
  yes_count: number;
  active_member_count: number;
  expires_at: string;
  livekit_room_name?: string | null;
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
      'group-study-vote',
      15,
      60,
      req,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    const parsedBody = await parseJsonBody<VotePayload>(req);
    if ('errorResponse' in parsedBody) {
      return parsedBody.errorResponse;
    }
    const body = parsedBody.data;
    const adminClient = createAdminSupabaseClient();

    if (body.action === 'initiate') {
      if (!isUuid(body.roomId) || !isUuid(body.targetUserId)) {
        return jsonResponse(
          { error: 'Valid roomId and targetUserId are required' },
          400,
          undefined,
          req,
        );
      }
      const roomId = body.roomId.trim();
      const targetUserId = body.targetUserId.trim();
<<<<<<< HEAD

      if (targetUserId === user.id) {
        return jsonResponse(
          { error: 'You cannot start a removal vote against yourself' },
          400,
          undefined,
          req,
        );
      }

      const { data: room } = await adminClient
        .from('study_rooms')
        .select('id, status, active_until')
        .eq('id', roomId)
        .maybeSingle();

      const roomExpired = Boolean(
        room?.active_until && new Date(room.active_until).getTime() <= Date.now(),
      );
      if (!room || room.status !== 'active' || roomExpired) {
        return jsonResponse(
          { error: 'Study room is no longer active' },
          404,
          undefined,
          req,
        );
      }

      // Verify both caller and target are active members of the room
      const { data: members } = await adminClient
        .from('study_room_members')
        .select('user_id')
        .eq('room_id', roomId);

      const memberIds = (members ?? []).map((m) => m.user_id);
      if (!memberIds.includes(user.id) || !memberIds.includes(targetUserId)) {
        return jsonResponse(
          { error: 'Both users must be active members of this room' },
          403,
          undefined,
          req,
        );
      }

      // In a 2-person room, >50% requires 2 yes votes which is impossible because
      // the target user cannot vote. Require >= 3 active members for majority polls.
      if (memberIds.length < 3) {
        return jsonResponse(
          {
            error:
              'At least 3 active members are required to hold a >50% majority vote',
          },
          400,
          undefined,
          req,
        );
      }

      // Rate-limit: 1 vote initiation per initiator every 2 minutes in a room
      const cooldownSince = new Date(
        Date.now() - INITIATE_COOLDOWN_MS,
      ).toISOString();
      const { data: recentVotes } = await adminClient
        .from('kick_votes')
        .select('id')
        .eq('room_id', roomId)
        .eq('initiator_user_id', user.id)
        .gte('created_at', cooldownSince)
        .limit(1);

      if (recentVotes && recentVotes.length > 0) {
        return jsonResponse(
          { error: 'Please wait before initiating another vote' },
          429,
          undefined,
          req,
        );
      }

      // Prevent duplicate concurrent votes against the same target (backed by unique partial index)
      const nowIso = new Date().toISOString();
      const { data: existingOpenVote } = await adminClient
        .from('kick_votes')
        .select('id')
        .eq('room_id', roomId)
        .eq('target_user_id', targetUserId)
        .eq('status', 'open')
        .gt('expires_at', nowIso)
        .maybeSingle();

      if (existingOpenVote) {
        return jsonResponse(
          { error: 'A removal vote is already active for this participant' },
          409,
          undefined,
          req,
        );
      }

=======
>>>>>>> 66acf41 (4th commit)
      const expiresAt = new Date(Date.now() + VOTE_DURATION_MS).toISOString();

      const { data: rpcData, error: rpcError } = await adminClient.rpc(
        'initiate_kick_vote_atomic',
        {
          p_room_id: roomId,
          p_target_user_id: targetUserId,
          p_initiator_user_id: user.id,
          p_expires_at: expiresAt,
        },
      );

<<<<<<< HEAD
      if (insertError || !vote) {
        if (insertError?.code === '23505') {
          return jsonResponse(
            { error: 'A removal vote is already active for this participant' },
            409,
            undefined,
            req,
          );
        }
        return jsonResponse({ error: 'Unable to start vote' }, 500, undefined, req);
=======
      if (rpcError || !rpcData) {
        const msg = rpcError?.message ?? 'Unable to start vote';
        if (rpcError?.code === '42501') {
          return jsonResponse({ error: msg }, 403, undefined, req);
        }
        if (rpcError?.code === '23505') {
          return jsonResponse({ error: msg }, 409, undefined, req);
        }
        if (rpcError?.code === '54000') {
          return jsonResponse({ error: msg }, 429, undefined, req);
        }
        if (rpcError?.code === 'P0002') {
          return jsonResponse({ error: msg }, 404, undefined, req);
        }
        return jsonResponse({ error: msg }, 400, undefined, req);
>>>>>>> 66acf41 (4th commit)
      }

      const vote = rpcData as InitiateVoteRpcResult;

<<<<<<< HEAD
      if (ballotErr) {
        await adminClient.from('kick_votes').delete().eq('id', vote.id);
        return jsonResponse({ error: 'Unable to record initial ballot' }, 500, undefined, req);
      }

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('display_name')
        .eq('id', targetUserId)
        .maybeSingle();

      const targetDisplayName = targetProfile?.display_name ?? 'Participant';

      // Broadcast ANONYMOUSLY (never include initiator_user_id)
      await broadcastRealtimeEvent(`room:${roomId}`, 'kick_vote_started', {
        voteId: vote.id,
        roomId: vote.room_id,
        targetUserId: vote.target_user_id,
        targetDisplayName,
        yesCount: vote.yes_count,
        activeMemberCount: vote.active_member_count,
        expiresAt: vote.expires_at,
      });

      return jsonResponse({
        voteId: vote.id,
        status: vote.status,
        yesCount: vote.yes_count,
        activeMemberCount: vote.active_member_count,
        expiresAt: vote.expires_at,
      }, 200, undefined, req);
=======
      // Signal room members without leaking user UUIDs on unauthenticated Broadcast;
      // members pull sanitized state over membership-verified `get_room_open_vote`.
      await broadcastRealtimeEvent(`room:${roomId}`, 'kick_vote_refresh', {
        voteId: vote.vote_id,
        status: vote.status,
      });

      return jsonResponse(
        {
          voteId: vote.vote_id,
          status: vote.status,
          yesCount: vote.yes_count,
          activeMemberCount: vote.active_member_count,
          expiresAt: vote.expires_at,
        },
        200,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    if (body.action === 'cast') {
      const { choice } = body;
      if (!isUuid(body.voteId) || (choice !== 'yes' && choice !== 'no')) {
        return jsonResponse(
          { error: 'Valid voteId and choice are required' },
          400,
          undefined,
          req,
        );
      }
      const voteId = body.voteId.trim();

      const { data: rpcData, error: rpcError } = await adminClient.rpc(
        'cast_kick_vote_atomic',
        {
          p_vote_id: voteId,
          p_voter_user_id: user.id,
          p_choice: choice,
        },
      );

<<<<<<< HEAD
      if (!vote || vote.status !== 'open') {
        return jsonResponse({ error: 'Vote is no longer open' }, 409, undefined, req);
      }

      if (new Date(vote.expires_at).getTime() <= Date.now()) {
        const { data: expiredRow } = await adminClient
          .from('kick_votes')
          .update({ status: 'expired', resolved_at: new Date().toISOString() })
          .eq('id', voteId)
          .eq('status', 'open')
          .select('id')
          .maybeSingle();

        if (expiredRow) {
          await broadcastRealtimeEvent(
            `room:${vote.room_id}`,
            'kick_vote_expired',
            {
              voteId: vote.id,
              targetUserId: vote.target_user_id,
            },
          );
        }
        return jsonResponse({ error: 'Vote has expired' }, 410, undefined, req);
      }

      if (vote.target_user_id === user.id) {
        return jsonResponse(
          { error: 'You cannot vote in a removal poll targeting yourself' },
          403,
          undefined,
          req,
=======
      if (rpcError || !rpcData) {
        const msg = rpcError?.message ?? 'Failed to record vote';
        if (rpcError?.code === '42501') {
          return jsonResponse({ error: msg }, 403, undefined, req);
        }
        if (rpcError?.code === '23505') {
          return jsonResponse(
            { error: 'You have already voted' },
            409,
            undefined,
            req,
          );
        }
        if (rpcError?.code === '54000') {
          return jsonResponse({ error: msg }, 409, undefined, req);
        }
        if (rpcError?.code === 'P0002') {
          return jsonResponse({ error: msg }, 404, undefined, req);
        }
        return jsonResponse({ error: msg }, 500, undefined, req);
      }

      const result = rpcData as CastVoteRpcResult;

      if (result.status === 'expired') {
        await broadcastRealtimeEvent(
          `room:${result.room_id}`,
          'kick_vote_expired',
          { voteId: result.vote_id },
>>>>>>> 66acf41 (4th commit)
        );
        return jsonResponse({ error: 'Vote has expired' }, 410, undefined, req);
      }

<<<<<<< HEAD
      const { data: room } = await adminClient
        .from('study_rooms')
        .select('status, active_until')
        .eq('id', vote.room_id)
        .maybeSingle();

      if (
        !room ||
        room.status !== 'active' ||
        (room.active_until && new Date(room.active_until).getTime() <= Date.now())
      ) {
        return jsonResponse({ error: 'Study room is no longer active' }, 409, undefined, req);
      }

      const { data: membership } = await adminClient
        .from('study_room_members')
        .select('user_id')
        .eq('room_id', vote.room_id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!membership) {
        return jsonResponse({ error: 'Not an active room member' }, 403, undefined, req);
      }

      const { error: ballotError } = await adminClient
        .from('kick_vote_ballots')
        .insert({
          vote_id: voteId,
          voter_user_id: user.id,
          choice,
        });

      if (ballotError) {
        if (ballotError.code === '23505') {
          return jsonResponse({ error: 'You have already voted' }, 409, undefined, req);
        }
        return jsonResponse({ error: 'Failed to record vote' }, 500, undefined, req);
      }

      const { count: yesTotal } = await adminClient
        .from('kick_vote_ballots')
        .select('*', { count: 'exact', head: true })
        .eq('vote_id', voteId)
        .eq('choice', 'yes');

      const yesCount = yesTotal ?? 0;

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('display_name')
        .eq('id', vote.target_user_id)
        .maybeSingle();

      const targetDisplayName = targetProfile?.display_name ?? 'Participant';

      // Strict >50% majority check within 30 seconds
      if (yesCount * 2 > vote.active_member_count) {
        const resolvedAt = new Date().toISOString();

        const { data: closedVote, error: voteUpdateError } = await adminClient
          .from('kick_votes')
          .update({
            yes_count: yesCount,
            status: 'passed',
            resolved_at: resolvedAt,
          })
          .eq('id', voteId)
          .eq('status', 'open')
          .select('id')
          .maybeSingle();

        if (voteUpdateError) {
          return jsonResponse({ error: 'Unable to finalize vote result' }, 500, undefined, req);
        }

        if (!closedVote) {
          return jsonResponse({
            voteId: vote.id,
            status: 'passed',
            yesCount,
            activeMemberCount: vote.active_member_count,
          }, 200, undefined, req);
        }

        // 1. Add to session `room_bans` so victim cannot rejoin
        const { error: banErr } = await adminClient.from('room_bans').upsert(
          {
            room_id: vote.room_id,
            banned_user_id: vote.target_user_id,
            reason: 'democratic_vote',
          },
          { onConflict: 'room_id,banned_user_id' },
        );
        if (banErr) {
          return jsonResponse({ error: 'Unable to enforce session ban' }, 500, undefined, req);
        }

        // 2. Remove from active room & reset their matchmaking queue via leave RPC
        // (also promotes next host if the kicked user happened to be room host)
        await adminClient.rpc('leave_study_room', {
          p_user_id: vote.target_user_id,
          p_room_id: vote.room_id,
        });

        // 3. Immediately disconnect & revoke LiveKit session
        const { data: roomInfo } = await adminClient
          .from('study_rooms')
          .select('livekit_room_name')
          .eq('id', vote.room_id)
          .maybeSingle();

        if (roomInfo?.livekit_room_name) {
          try {
            await removeLiveKitParticipant(
              roomInfo.livekit_room_name,
              vote.target_user_id,
=======
      if (result.status === 'passed') {
        if (result.livekit_room_name) {
          try {
            await removeLiveKitParticipant(
              result.livekit_room_name,
              result.target_user_id,
>>>>>>> 66acf41 (4th commit)
            );
          } catch (err) {
            console.error(
              '[group-study-vote] LiveKit disconnect error:',
              err instanceof Error ? err.message : 'unknown',
            );
          }
        }

        await Promise.all([
          broadcastRealtimeEvent(
            `room:${result.room_id}`,
            'kick_vote_refresh',
            { voteId: result.vote_id, status: 'passed' },
          ),
          broadcastRealtimeEvent(
            `room:${result.room_id}`,
            'room_members_changed',
            { roomId: result.room_id },
          ),
        ]);

<<<<<<< HEAD
        return jsonResponse({
          voteId: vote.id,
          status: 'passed',
          yesCount,
          activeMemberCount: vote.active_member_count,
        }, 200, undefined, req);
      }

      const { error: countErr } = await adminClient
        .from('kick_votes')
        .update({ yes_count: yesCount })
        .eq('id', voteId);

      if (countErr) {
        return jsonResponse({ error: 'Unable to update ballot tally' }, 500, undefined, req);
      }

      await broadcastRealtimeEvent(`room:${vote.room_id}`, 'kick_vote_updated', {
        voteId: vote.id,
        roomId: vote.room_id,
        targetUserId: vote.target_user_id,
        targetDisplayName,
        yesCount,
        activeMemberCount: vote.active_member_count,
        expiresAt: vote.expires_at,
      });

      return jsonResponse({
        voteId: vote.id,
        status: 'open',
        yesCount,
        activeMemberCount: vote.active_member_count,
        expiresAt: vote.expires_at,
      }, 200, undefined, req);
=======
        return jsonResponse(
          {
            voteId: result.vote_id,
            status: 'passed',
            yesCount: result.yes_count,
            activeMemberCount: result.active_member_count,
          },
          200,
          undefined,
          req,
        );
      }

      await broadcastRealtimeEvent(`room:${result.room_id}`, 'kick_vote_refresh', {
        voteId: result.vote_id,
        status: 'open',
      });

      return jsonResponse(
        {
          voteId: result.vote_id,
          status: 'open',
          yesCount: result.yes_count,
          activeMemberCount: result.active_member_count,
          expiresAt: result.expires_at,
        },
        200,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    if (body.action === 'resolve') {
      if (!isUuid(body.voteId)) {
<<<<<<< HEAD
        return jsonResponse({ error: 'Valid voteId is required' }, 400, undefined, req);
=======
        return jsonResponse(
          { error: 'Valid voteId is required' },
          400,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }
      const voteId = body.voteId.trim();

      const { data: vote } = await adminClient
        .from('kick_votes')
        .select('id, room_id, status, expires_at')
        .eq('id', voteId)
        .maybeSingle();

      if (!vote) {
        return jsonResponse({ error: 'Vote not found' }, 404, undefined, req);
      }

      const { data: membership } = await adminClient
        .from('study_room_members')
        .select('user_id')
        .eq('room_id', vote.room_id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!membership) {
        return jsonResponse({ error: 'Forbidden' }, 403, undefined, req);
      }

      if (
        vote.status === 'open' &&
        new Date(vote.expires_at).getTime() <= Date.now()
      ) {
        const { data: updatedRow } = await adminClient
          .from('kick_votes')
          .update({ status: 'expired', resolved_at: new Date().toISOString() })
          .eq('id', voteId)
          .eq('status', 'open')
          .select('id')
          .maybeSingle();

        if (updatedRow) {
          await broadcastRealtimeEvent(
            `room:${vote.room_id}`,
            'kick_vote_expired',
            { voteId: vote.id },
          );
        }

<<<<<<< HEAD
        return jsonResponse({ voteId: vote.id, status: 'expired' }, 200, undefined, req);
      }

      return jsonResponse({ voteId: vote.id, status: vote.status }, 200, undefined, req);
=======
        return jsonResponse(
          { voteId: vote.id, status: 'expired' },
          200,
          undefined,
          req,
        );
      }

      return jsonResponse(
        { voteId: vote.id, status: vote.status },
        200,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    return jsonResponse({ error: 'Unsupported action' }, 400, undefined, req);
  } catch (err) {
    console.error(
      '[group-study-vote] error:',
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
