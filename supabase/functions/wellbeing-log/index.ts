import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { sanitizePlainText } from '../_shared/sanitize.ts';
import {
  createAdminSupabaseClient,
  createUserSupabaseClient,
} from '../_shared/supabaseClient.ts';
import {
  decryptWellbeingText,
  detectCrisisKeywords,
  encryptWellbeingText,
} from '../_shared/wellbeingCrypto.ts';

type WellbeingLogPayload =
  | {
      action: 'upsert';
      logDate?: string;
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
  | {
      action: 'list';
      days?: number;
    };

function isValidScore(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 5;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const userClient = createUserSupabaseClient(authHeader);
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const rateLimitRes = await enforceRateLimit(
      user.id,
      'wellbeing-log',
      20,
      600,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    const body = (await req.json()) as WellbeingLogPayload;

    if (body.action === 'list') {
      const days = Math.min(Math.max(Number(body.days ?? 14), 1), 30);
      const sinceDate = new Date(Date.now() - (days - 1) * 86_400_000)
        .toISOString()
        .slice(0, 10);

      const { data: rows, error } = await userClient
        .from('wellbeing_logs')
        .select(
          'id, log_date, mood_score, sleep_hours, stress_level, energy_level, adaptive_question, adaptive_score, encrypted_reflection, late_night_study_streak, skipped_sessions_count, crisis_keyword_flagged, created_at, updated_at',
        )
        .eq('user_id', user.id)
        .gte('log_date', sinceDate)
        .order('log_date', { ascending: false });

      if (error) {
        return jsonResponse({ error: 'Unable to load wellbeing logs' }, 500);
      }

      const logs = await Promise.all(
        (rows ?? []).map(async (row) => ({
          id: row.id,
          logDate: row.log_date,
          moodScore: row.mood_score,
          sleepHours: Number(row.sleep_hours),
          stressLevel: row.stress_level,
          energyLevel: row.energy_level,
          adaptiveQuestion: row.adaptive_question,
          adaptiveScore: row.adaptive_score,
          reflectionNote: await decryptWellbeingText(
            row.encrypted_reflection,
            user.id,
          ),
          lateNightStudyStreak: row.late_night_study_streak,
          skippedSessionsCount: row.skipped_sessions_count,
          crisisKeywordFlagged: row.crisis_keyword_flagged,
          createdAt: row.created_at,
        })),
      );

      return jsonResponse({ logs, daysLogged: logs.length });
    }

    if (body.action === 'upsert') {
      if (
        !isValidScore(body.moodScore) ||
        !isValidScore(body.stressLevel) ||
        !isValidScore(body.energyLevel) ||
        typeof body.sleepHours !== 'number' ||
        body.sleepHours < 0 ||
        body.sleepHours > 24
      ) {
        return jsonResponse({ error: 'Invalid check-in metric values' }, 400);
      }

      if (
        body.adaptiveScore !== undefined &&
        body.adaptiveScore !== null &&
        !isValidScore(body.adaptiveScore)
      ) {
        return jsonResponse({ error: 'Invalid adaptive response score' }, 400);
      }

      // Compute passive metrics from the user's last 7 days of Study AI sessions
      const sevenDaysAgoIso = new Date(
        Date.now() - 7 * 86_400_000,
      ).toISOString();
      const { data: recentSessions } = await userClient
        .from('study_ai_sessions')
        .select('started_at, ends_at, status')
        .eq('user_id', user.id)
        .gte('created_at', sevenDaysAgoIso);

      let derivedLateNight = 0;
      let derivedSkipped = 0;
      const nowMs = Date.now();

      for (const session of recentSessions ?? []) {
        if (session.started_at) {
          const hour = new Date(session.started_at).getUTCHours();
          if (hour >= 23 || hour < 5) {
            derivedLateNight += 1;
          }
        }
        if (
          session.status === 'abandoned' ||
          (session.status === 'active' &&
            session.ends_at &&
            new Date(session.ends_at).getTime() < nowMs - 3_600_000)
        ) {
          derivedSkipped += 1;
        }
      }

      const lateNightStudyStreak = Math.max(
        derivedLateNight,
        Math.max(0, Number(body.lateNightStudyStreak ?? 0)),
      );
      const skippedSessionsCount = Math.max(
        derivedSkipped,
        Math.max(0, Number(body.skippedSessionsCount ?? 0)),
      );

      const reflectionNote = body.reflectionNote
        ? sanitizePlainText(body.reflectionNote, 1000) || null
        : null;
      const safeAdaptiveQuestion = body.adaptiveQuestion
        ? sanitizePlainText(body.adaptiveQuestion, 240) || null
        : null;
      const crisisKeywordFlagged =
        detectCrisisKeywords(reflectionNote) ||
        detectCrisisKeywords(safeAdaptiveQuestion);

      const encryptedReflection = await encryptWellbeingText(
        reflectionNote,
        user.id,
      );

      const logDate =
        body.logDate && /^\d{4}-\d{2}-\d{2}$/.test(body.logDate)
          ? body.logDate
          : new Date().toISOString().slice(0, 10);

      const adminClient = createAdminSupabaseClient();
      const { data: saved, error: upsertError } = await adminClient
        .from('wellbeing_logs')
        .upsert(
          {
            user_id: user.id,
            log_date: logDate,
            mood_score: body.moodScore,
            sleep_hours: Math.round(body.sleepHours * 10) / 10,
            stress_level: body.stressLevel,
            energy_level: body.energyLevel,
            adaptive_question: safeAdaptiveQuestion,
            adaptive_score: body.adaptiveScore ?? null,
            encrypted_reflection: encryptedReflection,
            late_night_study_streak: lateNightStudyStreak,
            skipped_sessions_count: skippedSessionsCount,
            crisis_keyword_flagged: crisisKeywordFlagged,
          },
          { onConflict: 'user_id,log_date' },
        )
        .select(
          'id, log_date, mood_score, sleep_hours, stress_level, energy_level, adaptive_question, adaptive_score, late_night_study_streak, skipped_sessions_count, crisis_keyword_flagged, created_at',
        )
        .single();

      if (upsertError || !saved) {
        return jsonResponse({ error: 'Unable to save wellbeing log' }, 500);
      }

      return jsonResponse({
        log: {
          id: saved.id,
          logDate: saved.log_date,
          moodScore: saved.mood_score,
          sleepHours: Number(saved.sleep_hours),
          stressLevel: saved.stress_level,
          energyLevel: saved.energy_level,
          adaptiveQuestion: saved.adaptive_question,
          adaptiveScore: saved.adaptive_score,
          reflectionNote,
          lateNightStudyStreak: saved.late_night_study_streak,
          skippedSessionsCount: saved.skipped_sessions_count,
          crisisKeywordFlagged: saved.crisis_keyword_flagged,
          createdAt: saved.created_at,
        },
        crisisKeywordFlagged,
      });
    }

    return jsonResponse({ error: 'Unsupported action' }, 400);
  } catch (err) {
    console.error(
      '[wellbeing-log] error:',
      err instanceof Error ? err.message : 'unknown',
    );
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
});
