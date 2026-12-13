import type {
  CounselorBookingRow,
  CounselorRow,
  WellbeingReportRow,
} from '@shared/api';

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
  logDate?: string;
  timezoneOffsetMinutes?: number;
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
