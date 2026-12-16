import type { PublicProfile, StudyRoomRow } from '@shared/api';
import type { StudyNiche } from '@shared/security';

export interface StudyRoomWithHost extends StudyRoomRow {
  host?: PublicProfile | null;
}

export interface OpenStudyRoomListItem {
  id: string;
  title: string;
  study_niche: StudyNiche;
  max_participants: number;
  memberCount: number;
  hostDisplayName: string;
  active_until: string | null;
  created_at: string;
}

export interface OpenRoomUpdateAlert {
  roomId: string;
  studyNiche: StudyNiche;
  title: string;
  hostDisplayName: string;
  memberCount: number;
  maxParticipants: number;
}

export type MatchmakingResponse =
  | {
      status: 'matched';
      roomId: string;
      createdNewRoom?: boolean;
      studyNiche: StudyNiche;
      study_niche?: StudyNiche;
      title?: string;
      memberCount: number;
      maxParticipants?: number;
    }
  | {
      status: 'waiting';
      roomId: null;
      studyNiche: StudyNiche;
      waitingCount: number;
      neededCount: number;
    };

export type MatchmakingHeartbeatResponse = {
  status: 'idle' | 'waiting' | 'matched' | 'cancelled';
  studyNiche: StudyNiche | null;
  matchedRoomId: string | null;
  waitingCount: number;
};

export interface LiveKitCredentials {
  token: string;
  livekitUrl: string;
  roomName: string;
  ttlSeconds?: number;
}

export interface ActiveKickVote {
  voteId: string;
  roomId: string;
  targetUserId: string;
  targetDisplayName: string;
  yesCount: number;
  activeMemberCount: number;
  expiresAt: string;
}

export interface RoomChatMessage {
  id: string;
  senderDisplayName: string;
  text: string;
  sentAt: string;
  isLocal: boolean;
}

export interface RoomMemberProfile {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  role: 'host' | 'member';
}
