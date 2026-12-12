import { fetchPublicProfilesByIds } from '@features/auth';
import { type StudyRoomRow, supabase } from '@shared/api';
import type { StudyNiche } from '@shared/security';

import type {
  LiveKitCredentials,
  MatchmakingResponse,
  RoomMemberProfile,
} from '../types';

async function invokeGroupStudyFunction<T>(
  functionName: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T & { error?: string }>(
    functionName,
    { body },
  );

  if (error) {
    throw new Error(error.message || 'Request failed');
  }
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
  if (!data) {
    throw new Error('Empty response from server');
  }

  return data;
}

export async function enqueueMatchmaking(): Promise<MatchmakingResponse> {
  return invokeGroupStudyFunction<MatchmakingResponse>(
    'group-study-matchmake',
    { action: 'enqueue' },
  );
}

export async function cancelMatchmaking(): Promise<void> {
  await invokeGroupStudyFunction<{ status: string }>('group-study-matchmake', {
    action: 'cancel',
  });
}

export async function leaveStudyRoom(roomId: string): Promise<void> {
  await invokeGroupStudyFunction<{ status: string }>('group-study-matchmake', {
    action: 'leave',
    roomId,
  });
}

export async function fetchLiveKitToken(
  roomId: string,
): Promise<LiveKitCredentials> {
  return invokeGroupStudyFunction<LiveKitCredentials>('group-study-token', {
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
  return invokeGroupStudyFunction('group-study-vote', {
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
  return invokeGroupStudyFunction('group-study-vote', {
    action: 'cast',
    voteId,
    choice,
  });
}

export async function resolveKickVote(voteId: string): Promise<void> {
  await invokeGroupStudyFunction('group-study-vote', {
    action: 'resolve',
    voteId,
  });
}

export async function fetchActiveRoomsByNiche(
  niche: StudyNiche,
): Promise<Array<StudyRoomRow & { memberCount: number }>> {
  const { data: rooms, error } = await supabase
    .from('study_rooms')
    .select(
      'id, host_id, title, study_niche, is_private, max_participants, status, livekit_room_name, active_until, created_at, updated_at',
    )
    .eq('status', 'active')
    .eq('is_private', false)
    .eq('study_niche', niche)
    .order('created_at', { ascending: false })
    .limit(15);

  if (error) {
    throw error;
  }

  const roomList = rooms ?? [];
  if (roomList.length === 0) {
    return [];
  }

  const { data: memberRows } = await supabase
    .from('study_room_members')
    .select('room_id')
    .in(
      'room_id',
      roomList.map((r) => r.id),
    );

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

export async function joinOpenStudyRoom(
  roomId: string,
  userId: string,
): Promise<void> {
  const { error } = await supabase.from('study_room_members').insert({
    room_id: roomId,
    user_id: userId,
    role: 'member',
  });

  if (error) {
    throw error;
  }
}
