import { invokeEdgeFunction, supabase } from '@shared/api';

import type {
  Counselor,
  CounselorBooking,
  CounselorFilterOptions,
  CreateCounselorBookingInput,
  DecryptedWellbeingLog,
  UpsertWellbeingLogInput,
  WellbeingReport,
} from '../types';
import { getLocalCalendarDate } from '../utils/wellbeingSafety';

const REPORT_COLUMNS =
  'id, user_id, window_start_date, window_end_date, days_analyzed, screening_level, phq9_theme_summary, gad7_theme_summary, behavioral_trends, supportive_recommendations, recommend_professional_support, crisis_flagged, disclaimer, created_at' as const;

function getTimezoneOffsetMinutes(): number {
  return -new Date().getTimezoneOffset();
}

export async function fetchWellbeingLogs(
  days = 14,
): Promise<{ logs: DecryptedWellbeingLog[]; daysLogged: number }> {
  return invokeEdgeFunction('wellbeing-log', {
    action: 'list',
    days,
    timezoneOffsetMinutes: getTimezoneOffsetMinutes(),
  });
}

export async function saveDailyWellbeingLog(
  input: UpsertWellbeingLogInput,
): Promise<{ log: DecryptedWellbeingLog; crisisKeywordFlagged: boolean }> {
  return invokeEdgeFunction('wellbeing-log', {
    action: 'upsert',
    ...input,
    logDate: input.logDate ?? getLocalCalendarDate(),
    timezoneOffsetMinutes:
      input.timezoneOffsetMinutes ?? getTimezoneOffsetMinutes(),
  });
}

export async function generateWellbeingReport(
  windowDays = 14,
): Promise<{ report: WellbeingReport }> {
  return invokeEdgeFunction('wellbeing-report', {
    windowDays,
    timezoneOffsetMinutes: getTimezoneOffsetMinutes(),
  });
}

export async function fetchWellbeingReports(
  userId: string,
): Promise<WellbeingReport[]> {
  const { data, error } = await supabase
    .from('wellbeing_reports')
    .select(REPORT_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    throw error;
  }

  return data ?? [];
}

export async function fetchWellbeingReportById(
  reportId: string,
  userId: string,
): Promise<WellbeingReport | null> {
  const { data, error } = await supabase
    .from('wellbeing_reports')
    .select(REPORT_COLUMNS)
    .eq('id', reportId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export async function fetchVerifiedCounselors(
  filters: CounselorFilterOptions = {},
): Promise<Counselor[]> {
  let query = supabase
    .from('counselors')
    .select(
      'id, full_name, credentials, specialties, languages, fee_inr, availability_window, next_available_slot, bio, verified, created_at',
    )
    .eq('verified', true)
    .order('fee_inr', { ascending: true });

  if (filters.language && filters.language !== 'All') {
    query = query.contains('languages', [filters.language]);
  }
  if (
    typeof filters.maxFee === 'number' &&
    Number.isFinite(filters.maxFee)
  ) {
    query = query.lte('fee_inr', filters.maxFee);
  }
  if (filters.availability && filters.availability !== 'all') {
    query = query.eq('availability_window', filters.availability);
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data ?? [];
}

export async function fetchCounselorBookings(
  userId: string,
): Promise<CounselorBooking[]> {
  const { data, error } = await supabase
    .from('counselor_bookings')
    .select(
      'id, user_id, counselor_id, preferred_slot, preferred_language, session_mode, status, created_at',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(15);

  if (error) {
    throw error;
  }

  return data ?? [];
}

export async function createCounselorBooking(
  userId: string,
  input: CreateCounselorBookingInput,
): Promise<CounselorBooking> {
  const { data, error } = await supabase
    .from('counselor_bookings')
    .insert({
      user_id: userId,
      counselor_id: input.counselorId,
      preferred_slot: input.preferredSlot,
      preferred_language: input.preferredLanguage,
      session_mode: input.sessionMode,
      status: 'requested',
    })
    .select(
      'id, user_id, counselor_id, preferred_slot, preferred_language, session_mode, status, created_at',
    )
    .single();

  if (error || !data) {
    throw error ?? new Error('Unable to book counselor');
  }

  return data;
}

export async function cancelCounselorBooking(
  bookingId: string,
  userId: string,
): Promise<CounselorBooking> {
  const { data, error } = await supabase
    .from('counselor_bookings')
    .update({ status: 'cancelled' })
    .eq('id', bookingId)
    .eq('user_id', userId)
    .eq('status', 'requested')
    .select(
      'id, user_id, counselor_id, preferred_slot, preferred_language, session_mode, status, created_at',
    )
    .single();

  if (error || !data) {
    throw error ?? new Error('Unable to cancel booking request');
  }

  return data;
}
