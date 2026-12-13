import { fetchPublicProfilesByIds } from '@features/auth';
import { invokeEdgeFunction, type StudyRoomRow, supabase } from '@shared/api';
import type { StudyNiche } from '@shared/security';

import type {
  LiveKitCredentials,
  MatchmakingResponse,
  RoomMemberProfile,
} from '../types';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function enqueueMatchmaking(): Promise<MatchmakingResponse> {
  return invokeEdgeFunction<MatchmakingResponse>('group-study-matchmake', {
    action: 'enqueue',
  });
}

export async function cancelMatchmaking(): Promise<void> {
  await invokeEdgeFunction<{ status: string }>('group-study-matchmake', {
    action: 'cancel',
  });
}

export async function joinOpenStudyRoom(roomId: string): Promise<void> {
  await invokeEdgeFunction<{ status: string; roomId: string }>(
    'group-study-matchmake',
    {
      action: 'join',
      roomId,
    },
  );
}

export async function leaveStudyRoom(roomId: string): Promise<void> {
  await invokeEdgeFunction<{ status: string }>('group-study-matchmake', {
    action: 'leave',
    roomId,
  });
}

export async function fetchMyQueueStatus(userId: string): Promise<{
  status: 'idle' | 'waiting' | 'matched' | 'cancelled';
  matchedRoomId: string | null;
}> {
  const { data, error } = await supabase
    .from('matchmaking_queue')
    .select('status, matched_room_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) {
    return { status: 'idle', matchedRoomId: null };
  }

  return {
    status: data.status,
    matchedRoomId: data.matched_room_id,
  };
}

export async function fetchLiveKitToken(
  roomId: string,
): Promise<LiveKitCredentials> {
  return invokeEdgeFunction<LiveKitCredentials>('group-study-token', {
    roomId,
  });
}

export async function initiateKickVote(
  roomId: string,
  targetUserId: string,
): Promise<{
  voteId: string;
  status: string;
  yesCount: number;
  activeMemberCount: number;
  expiresAt: string;
}> {
  return invokeEdgeFunction('group-study-vote', {
    action: 'initiate',
    roomId,
    targetUserId,
  });
}

export async function castKickVote(
  voteId: string,
  choice: 'yes' | 'no',
): Promise<{
  voteId: string;
  status: string;
  yesCount: number;
  activeMemberCount: number;
}> {
  return invokeEdgeFunction('group-study-vote', {
    action: 'cast',
    voteId,
    choice,
  });
}

export async function resolveKickVote(voteId: string): Promise<void> {
  await invokeEdgeFunction('group-study-vote', {
    action: 'resolve',
    voteId,
  });
}

export async function fetchActiveRoomsByNiche(
  niche: StudyNiche,
): Promise<Array<StudyRoomRow & { memberCount: number }>> {
  const nowIso = new Date().toISOString();
  const { data: rooms, error } = await supabase
    .from('study_rooms')
    .select(
      'id, host_id, title, study_niche, is_private, max_participants, status, livekit_room_name, active_until, created_at, updated_at',
    )
    .eq('status', 'active')
    .eq('is_private', false)
    .eq('study_niche', niche)
    .or(`active_until.is.null,active_until.gt.${nowIso}`)
    .order('created_at', { ascending: false })
    .limit(15);

  if (error) {
    throw error;
  }

  const roomList = rooms ?? [];
  if (roomList.length === 0) {
    return [];
  }

  const { data: memberRows, error: memberError } = await supabase
    .from('study_room_members')
    .select('room_id')
    .in(
      'room_id',
      roomList.map((r) => r.id),
    );

  if (memberError) {
    throw memberError;
  }

  const countMap = new Map<string, number>();
  for (const row of memberRows ?? []) {
    countMap.set(row.room_id, (countMap.get(row.room_id) ?? 0) + 1);
  }

  return roomList.map((room) => ({
    ...room,
    memberCount: countMap.get(room.id) ?? 0,
  }));
}

export async function fetchRoomDetails(
  roomId: string,
): Promise<StudyRoomRow | null> {
  if (!UUID_REGEX.test(roomId)) {
    return null;
  }

  const { data, error } = await supabase
    .from('study_rooms')
    .select(
      'id, host_id, title, study_niche, is_private, max_participants, status, livekit_room_name, active_until, created_at, updated_at',
    )
    .eq('id', roomId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export async function fetchRoomMembersWithProfiles(
  roomId: string,
): Promise<RoomMemberProfile[]> {
  if (!UUID_REGEX.test(roomId)) {
    return [];
  }

  const { data: members, error } = await supabase
    .from('study_room_members')
    .select('user_id, role')
    .eq('room_id', roomId);

  if (error) {
    throw error;
  }

  const memberList = members ?? [];
  if (memberList.length === 0) {
    return [];
  }

  const profiles = await fetchPublicProfilesByIds(
    memberList.map((m) => m.user_id),
  );
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  return memberList.map((member) => {
    const profile = profileMap.get(member.user_id);
    return {
      userId: member.user_id,
      displayName: profile?.display_name ?? 'Learner',
      avatarUrl: profile?.avatar_url ?? null,
      role: member.role,
    };
  });
}
