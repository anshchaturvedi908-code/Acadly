import type { PublicProfile, StudyRoomRow } from '@shared/api';
import type { StudyNiche } from '@shared/security';

export interface StudyRoomWithHost extends StudyRoomRow {
  host?: PublicProfile | null;
}

export type MatchmakingResponse =
  | {
      status: 'matched';
      roomId: string;
      studyNiche: StudyNiche;
      memberCount: number;
    }
  | {
      status: 'waiting';
      roomId: null;
      studyNiche: StudyNiche;
      waitingCount: number;
      neededCount: number;
    };

export interface LiveKitCredentials {
  token: string;
  livekitUrl: string;
  roomName: string;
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
