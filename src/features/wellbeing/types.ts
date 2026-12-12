import type {
  CounselorBookingRow,
  CounselorRow,
  WellbeingCheckinRow,
  WellbeingReportRow,
} from '@shared/api';

export type WellbeingCheckin = WellbeingCheckinRow;

export interface CreateCheckinInput {
  mood_score: number;
  stress_level: number;
  focus_minutes: number;
  reflection_note?: string | null;
}

export interface DecryptedWellbeingLog {
  id: string;
  logDate: string;
  moodScore: number;
  sleepHours: number;
  stressLevel: number;
  energyLevel: number;
  adaptiveQuestion: string | null;
  adaptiveScore: number | null;
  reflectionNote: string | null;
  lateNightStudyStreak: number;
  skippedSessionsCount: number;
  crisisKeywordFlagged: boolean;
  createdAt: string;
}

export interface UpsertWellbeingLogInput {
  moodScore: number;
  sleepHours: number;
  stressLevel: number;
  energyLevel: number;
  adaptiveQuestion?: string;
  adaptiveScore?: number;
  reflectionNote?: string;
  lateNightStudyStreak?: number;
  skippedSessionsCount?: number;
}

export type WellbeingReport = WellbeingReportRow;
export type Counselor = CounselorRow;
export type CounselorBooking = CounselorBookingRow;

export interface CounselorFilterOptions {
  language?: string;
  maxFee?: number | null;
  availability?: 'all' | 'today' | 'this_week' | 'weekends';
}

export interface CreateCounselorBookingInput {
  counselorId: string;
  preferredSlot: string;
  preferredLanguage: string;
  sessionMode: 'video' | 'audio';
}
