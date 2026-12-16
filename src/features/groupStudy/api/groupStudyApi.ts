import { fetchPublicProfilesByIds } from '@features/auth';
import { invokeEdgeFunction, type StudyRoomRow, supabase } from '@shared/api';
<<<<<<< HEAD
import { isUuid, type StudyNiche } from '@shared/security';
=======
import { isValidUuid, type StudyNiche } from '@shared/security';
>>>>>>> 66acf41 (4th commit)

import type {
  LiveKitCredentials,
  MatchmakingHeartbeatResponse,
  MatchmakingResponse,
  OpenStudyRoomListItem,
  RoomMemberProfile,
} from '../types';

export async function enqueueMatchmaking(): Promise<MatchmakingResponse> {
  return invokeEdgeFunction<MatchmakingResponse>('group-study-matchmake', {
    action: 'enqueue',
  });
}

export async function sendMatchmakingHeartbeat(): Promise<MatchmakingHeartbeatResponse> {
  return invokeEdgeFunction<MatchmakingHeartbeatResponse>(
    'group-study-matchmake',
    {
      action: 'heartbeat',
    },
  );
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
): Promise<OpenStudyRoomListItem[]> {
  const { data, error } = await supabase.rpc('get_open_study_rooms', {
    p_niche: niche,
  });

  if (error) {
    throw error;
  }

  return (data ?? []).map((room) => ({
    id: room.id,
    title: room.title,
    study_niche: room.study_niche,
    max_participants: room.max_participants,
    memberCount: room.member_count,
    hostDisplayName: room.host_display_name || 'Study Peer',
    active_until: room.active_until,
    created_at: room.created_at,
  }));
}

export interface RoomOpenVoteRecord {
  id: string;
  room_id: string;
  target_user_id: string;
  status: string;
  active_member_count: number;
  yes_count: number;
  expires_at: string;
  created_at: string;
}

export async function fetchRoomOpenVote(
  roomId: string,
): Promise<RoomOpenVoteRecord | null> {
  if (!isValidUuid(roomId)) {
    return null;
  }

  const { data, error } = await supabase.rpc('get_room_open_vote', {
    p_room_id: roomId,
  });

  if (error) {
    throw error;
  }

  const rows = Array.isArray(data) ? data : [];
  return (rows[0] as RoomOpenVoteRecord | undefined) ?? null;
}

export async function fetchRoomDetails(
  roomId: string,
): Promise<StudyRoomRow | null> {
<<<<<<< HEAD
  if (!isUuid(roomId)) {
=======
  if (!isValidUuid(roomId)) {
>>>>>>> 66acf41 (4th commit)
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
<<<<<<< HEAD
  if (!isUuid(roomId)) {
=======
  if (!isValidUuid(roomId)) {
>>>>>>> 66acf41 (4th commit)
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
