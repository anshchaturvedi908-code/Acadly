import { supabase } from '@shared/api';

import type {
  Counselor,
  CounselorBooking,
  CounselorFilterOptions,
  CreateCounselorBookingInput,
  DecryptedWellbeingLog,
  UpsertWellbeingLogInput,
  WellbeingReport,
} from '../types';

async function invokeWellbeingFunction<T>(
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

export async function fetchWellbeingLogs(
  days = 14,
): Promise<{ logs: DecryptedWellbeingLog[]; daysLogged: number }> {
  return invokeWellbeingFunction('wellbeing-log', {
    action: 'list',
    days,
  });
}

export async function saveDailyWellbeingLog(
  input: UpsertWellbeingLogInput,
): Promise<{ log: DecryptedWellbeingLog; crisisKeywordFlagged: boolean }> {
  return invokeWellbeingFunction('wellbeing-log', {
    action: 'upsert',
    ...input,
  });
}

export async function generateWellbeingReport(
  windowDays = 14,
): Promise<{ report: WellbeingReport }> {
  return invokeWellbeingFunction('wellbeing-report', {
    windowDays,
  });
}

export async function fetchWellbeingReports(
  userId: string,
): Promise<WellbeingReport[]> {
  const { data, error } = await supabase
    .from('wellbeing_reports')
    .select(
      'id, user_id, window_start_date, window_end_date, days_analyzed, screening_level, phq9_theme_summary, gad7_theme_summary, behavioral_trends, supportive_recommendations, recommend_professional_support, crisis_flagged, disclaimer, created_at',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    throw error;
  }

  return data ?? [];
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
