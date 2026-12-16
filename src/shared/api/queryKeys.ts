import type { StudyNiche } from '@shared/security';

export const queryKeys = {
  profiles: {
    all: ['profiles'] as const,
    me: (userId: string) => ['profiles', 'me', userId] as const,
    publicById: (userId: string) => ['profiles', 'public', userId] as const,
    publicBatch: (ids: readonly string[]) =>
      ['profiles', 'public', 'batch', ...[...ids].sort()] as const,
    publicByNiche: (niche?: StudyNiche) =>
      ['profiles', 'public', 'list', niche ?? 'all'] as const,
  },
  groupStudy: {
    all: ['groupStudy'] as const,
    rooms: (niche?: StudyNiche) =>
      ['groupStudy', 'rooms', niche ?? 'all'] as const,
    room: (roomId: string) => ['groupStudy', 'room', roomId] as const,
    roomMembers: (roomId: string) =>
      ['groupStudy', 'room', roomId, 'members'] as const,
    activeVote: (roomId: string) =>
      ['groupStudy', 'room', roomId, 'activeVote'] as const,
    myQueueStatus: (userId: string) =>
      ['groupStudy', 'queue', userId] as const,
  },
  studyAI: {
    all: ['studyAI'] as const,
    sessions: (userId: string) => ['studyAI', 'sessions', userId] as const,
    session: (sessionId: string) => ['studyAI', 'session', sessionId] as const,
    quiz: (sessionId: string) => ['studyAI', 'quiz', sessionId] as const,
    tutor: (threadOrSessionId: string) =>
      ['studyAI', 'tutor', threadOrSessionId] as const,
    focusPreferences: (userId: string) =>
      ['studyAI', 'focusPreferences', userId] as const,
  },
  wellbeing: {
    all: ['wellbeing'] as const,
    logs: (userId: string, days = 14) =>
      ['wellbeing', 'logs', userId, days] as const,
    reports: (userId: string) => ['wellbeing', 'reports', userId] as const,
    counselors: (filters?: {
      language?: string;
      maxFee?: number | null;
      availability?: string;
    }) => ['wellbeing', 'counselors', filters ?? {}] as const,
    bookings: (userId: string) => ['wellbeing', 'bookings', userId] as const,
  },
} as const;
