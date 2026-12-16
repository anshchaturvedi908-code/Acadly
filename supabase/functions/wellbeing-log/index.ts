import {
<<<<<<< HEAD
  handleCorsPreflight,
=======
>>>>>>> 66acf41 (4th commit)
  jsonResponse,
  parseJsonBody,
  preflightResponse,
} from '../_shared/cors.ts';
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
      timezoneOffsetMinutes?: number;
      moodScore: number;
      sleepHours: number;
      stressLevel: number;
      energyLevel: number;
      adaptiveQuestion?: string;
      adaptiveScore?: number;
      reflectionNote?: string;
    }
  | {
      action: 'list';
      days?: number;
      timezoneOffsetMinutes?: number;
    };

function isValidScore(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 5;
}

function clampTimezoneOffset(raw: unknown): number {
  const offset = typeof raw === 'number' && Number.isInteger(raw) ? raw : 0;
  return Math.min(Math.max(offset, -720), 840);
}

function toLocalDateString(epochMs: number, offsetMinutes: number): string {
  return new Date(epochMs + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

function isRealCalendarDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return false;
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) {
    return false;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

async function computePassiveStudySignals(
  userClient: ReturnType<typeof createUserSupabaseClient>,
  userId: string,
  nowMs: number,
  offsetMinutes: number,
): Promise<{ lateNightStudyStreak: number; skippedSessionsCount: number }> {
  const fourteenDaysAgoIso = new Date(nowMs - 14 * 86_400_000).toISOString();
  const { data: recentSessions } = await userClient
    .from('study_ai_sessions')
    .select('started_at, ends_at, status')
    .eq('user_id', userId)
    .gte('created_at', fourteenDaysAgoIso);

  const lateNightDates = new Set<string>();
  const sevenDaysAgoMs = nowMs - 7 * 86_400_000;
  let skippedSessionsCount = 0;

  for (const session of recentSessions ?? []) {
    if (session.started_at) {
      const startMs = new Date(session.started_at).getTime();
      const shifted = new Date(startMs + offsetMinutes * 60_000);
      const localHour = shifted.getUTCHours();
      if (localHour >= 23 || localHour < 5) {
        // Group 00:00-04:59 under the night's calendar date for streak continuity
        const nightEpochMs =
          localHour < 5 ? startMs - 12 * 3_600_000 : startMs;
        lateNightDates.add(toLocalDateString(nightEpochMs, offsetMinutes));
      }
    }

    const relevantMs = session.ends_at
      ? new Date(session.ends_at).getTime()
      : session.started_at
        ? new Date(session.started_at).getTime()
        : nowMs;
    if (
      relevantMs >= sevenDaysAgoMs &&
      (session.status === 'abandoned' ||
        (session.status === 'active' &&
          session.ends_at &&
          new Date(session.ends_at).getTime() < nowMs - 3_600_000))
    ) {
      skippedSessionsCount += 1;
    }
  }

  // Count consecutive days ending today or yesterday with late-night sessions
  let streak = 0;
  let cursorMs = nowMs;
  const todayKey = toLocalDateString(nowMs, offsetMinutes);
  const yesterdayKey = toLocalDateString(nowMs - 86_400_000, offsetMinutes);
  if (!lateNightDates.has(todayKey) && lateNightDates.has(yesterdayKey)) {
    cursorMs = nowMs - 86_400_000;
  }

  while (streak < 14) {
    const key = toLocalDateString(cursorMs, offsetMinutes);
    if (!lateNightDates.has(key)) {
      break;
    }
    streak += 1;
    cursorMs -= 86_400_000;
  }

  return { lateNightStudyStreak: streak, skippedSessionsCount };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
<<<<<<< HEAD
    return handleCorsPreflight(req);
=======
    return preflightResponse(req);
>>>>>>> 66acf41 (4th commit)
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, undefined, req);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401, undefined, req);
    }

    const userClient = createUserSupabaseClient(authHeader);
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401, undefined, req);
    }

    const rateLimitRes = await enforceRateLimit(
      user.id,
      'wellbeing-log',
      20,
      600,
      req,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    const parsedBody = await parseJsonBody<WellbeingLogPayload>(req);
    if ('errorResponse' in parsedBody) {
      return parsedBody.errorResponse;
    }
    const body = parsedBody.data;
    const offsetMinutes = clampTimezoneOffset(body.timezoneOffsetMinutes);

    if (body.action === 'list') {
      const requestedDays =
        body.days === undefined ? 14 : Number(body.days);
      if (!Number.isInteger(requestedDays) || requestedDays < 1 || requestedDays > 30) {
<<<<<<< HEAD
        return jsonResponse({ error: 'days must be an integer between 1 and 30' }, 400, undefined, req);
=======
        return jsonResponse(
          { error: 'days must be an integer between 1 and 30' },
          400,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }

      const nowMs = Date.now();
      const localToday = toLocalDateString(nowMs, offsetMinutes);
      const sinceDate = toLocalDateString(
        nowMs - (requestedDays - 1) * 86_400_000,
        offsetMinutes,
      );

      const [{ data: rows, error }, livePassive] = await Promise.all([
        userClient
          .from('wellbeing_logs')
          .select(
            'id, log_date, mood_score, sleep_hours, stress_level, energy_level, adaptive_question, adaptive_score, encrypted_reflection, late_night_study_streak, skipped_sessions_count, crisis_keyword_flagged, created_at, updated_at',
          )
          .eq('user_id', user.id)
          .gte('log_date', sinceDate)
          .lte('log_date', localToday)
          .order('log_date', { ascending: false }),
        computePassiveStudySignals(userClient, user.id, nowMs, offsetMinutes),
      ]);

      if (error) {
<<<<<<< HEAD
        return jsonResponse({ error: 'Unable to load wellbeing logs' }, 500, undefined, req);
=======
        return jsonResponse(
          { error: 'Unable to load wellbeing logs' },
          500,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }

      const logs = await Promise.all(
        (rows ?? []).map(async (row, index) => ({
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
          lateNightStudyStreak:
            index === 0
              ? livePassive.lateNightStudyStreak
              : row.late_night_study_streak,
          skippedSessionsCount:
            index === 0
              ? livePassive.skippedSessionsCount
              : row.skipped_sessions_count,
          crisisKeywordFlagged: row.crisis_keyword_flagged,
          createdAt: row.created_at,
        })),
      );

      return jsonResponse({ logs, daysLogged: logs.length }, 200, undefined, req);
    }

    if (body.action === 'upsert') {
      if (
        !isValidScore(body.moodScore) ||
        !isValidScore(body.stressLevel) ||
        !isValidScore(body.energyLevel) ||
        typeof body.sleepHours !== 'number' ||
        !Number.isFinite(body.sleepHours) ||
        body.sleepHours < 0 ||
        body.sleepHours > 24
      ) {
<<<<<<< HEAD
        return jsonResponse({ error: 'Invalid check-in metric values' }, 400, undefined, req);
=======
        return jsonResponse(
          { error: 'Invalid check-in metric values' },
          400,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }

      if (
        body.adaptiveScore !== undefined &&
        body.adaptiveScore !== null &&
        !isValidScore(body.adaptiveScore)
      ) {
<<<<<<< HEAD
        return jsonResponse({ error: 'Invalid adaptive response score' }, 400, undefined, req);
=======
        return jsonResponse(
          { error: 'Invalid adaptive response score' },
          400,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }

      const nowMs = Date.now();
      const localToday = toLocalDateString(nowMs, offsetMinutes);
      const localYesterday = toLocalDateString(nowMs - 86_400_000, offsetMinutes);
      const utcYesterday = toLocalDateString(nowMs - 86_400_000, 0);
      const utcTomorrow = toLocalDateString(nowMs + 86_400_000, 0);

      let logDate = localToday;
      if (body.logDate !== undefined) {
        if (
          typeof body.logDate !== 'string' ||
          !isRealCalendarDate(body.logDate)
        ) {
<<<<<<< HEAD
          return jsonResponse({ error: 'Invalid logDate format' }, 400, undefined, req);
        }
        // Only allow today or yesterday (clock-skew tolerance) within global UTC bounds
        if (
          (body.logDate !== localToday && body.logDate !== localYesterday) ||
          body.logDate < utcYesterday ||
          body.logDate > utcTomorrow
        ) {
=======
          return jsonResponse(
            { error: 'Invalid logDate format' },
            400,
            undefined,
            req,
          );
        }
        if (body.logDate !== localToday && body.logDate !== localYesterday) {
>>>>>>> 66acf41 (4th commit)
          return jsonResponse(
            { error: 'Check-ins can only be logged for today' },
            400,
            undefined,
            req,
          );
        }
        logDate = body.logDate;
      }

      const adminClient = createAdminSupabaseClient();

      // Check existing log for today AND block timezone-flip farming (>1 new date in 20h)
      const twentyHoursAgoIso = new Date(nowMs - 20 * 3_600_000).toISOString();
      const [{ data: existingToday }, { data: recentCreated }] = await Promise.all([
        adminClient
          .from('wellbeing_logs')
          .select('id, encrypted_reflection, crisis_keyword_flagged')
          .eq('user_id', user.id)
          .eq('log_date', logDate)
          .maybeSingle(),
        adminClient
          .from('wellbeing_logs')
          .select('log_date')
          .eq('user_id', user.id)
          .gte('created_at', twentyHoursAgoIso),
      ]);

      if (!existingToday) {
        const distinctRecentDates = new Set(
          (recentCreated ?? []).map((r) => r.log_date),
        );
        if (distinctRecentDates.size >= 1) {
          return jsonResponse(
            {
              error:
                'Daily check-in already recorded for the current 20-hour period.',
            },
            429,
            undefined,
            req,
          );
        }
      }

      const passiveSignals = await computePassiveStudySignals(
        userClient,
        user.id,
        nowMs,
        offsetMinutes,
      );

      const hasExplicitNoteField = body.reflectionNote !== undefined;
      const rawReflection =
        typeof body.reflectionNote === 'string' ? body.reflectionNote : null;
      const rawAdaptiveQuestion =
        typeof body.adaptiveQuestion === 'string' ? body.adaptiveQuestion : null;

      const reflectionNote = rawReflection
        ? sanitizePlainText(rawReflection, 1000) || null
        : null;
      const safeAdaptiveQuestion = rawAdaptiveQuestion
        ? sanitizePlainText(rawAdaptiveQuestion, 240) || null
        : null;

      const newlyFlaggedCrisis =
        detectCrisisKeywords(rawReflection) ||
        detectCrisisKeywords(reflectionNote) ||
        detectCrisisKeywords(safeAdaptiveQuestion);

      // Preserve prior encrypted reflection & crisis flag when caller re-submits without touching reflectionNote
      let encryptedReflection = existingToday?.encrypted_reflection ?? null;
      let returnedReflectionNote: string | null = null;
      if (hasExplicitNoteField) {
        if (reflectionNote !== null) {
          encryptedReflection = await encryptWellbeingText(
            reflectionNote,
            user.id,
          );
          returnedReflectionNote = reflectionNote;
        } else if (existingToday?.encrypted_reflection && body.reflectionNote === '') {
          // Empty string preserves existing reflection unless explicitly replaced
          returnedReflectionNote = await decryptWellbeingText(
            existingToday.encrypted_reflection,
            user.id,
          );
        }
      } else if (existingToday?.encrypted_reflection) {
        returnedReflectionNote = await decryptWellbeingText(
          existingToday.encrypted_reflection,
          user.id,
        );
      }

      const crisisKeywordFlagged =
        Boolean(existingToday?.crisis_keyword_flagged) || newlyFlaggedCrisis;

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
            late_night_study_streak: passiveSignals.lateNightStudyStreak,
            skipped_sessions_count: passiveSignals.skippedSessionsCount,
            crisis_keyword_flagged: crisisKeywordFlagged,
          },
          { onConflict: 'user_id,log_date' },
        )
        .select(
          'id, log_date, mood_score, sleep_hours, stress_level, energy_level, adaptive_question, adaptive_score, late_night_study_streak, skipped_sessions_count, crisis_keyword_flagged, created_at',
        )
        .single();

      if (upsertError || !saved) {
<<<<<<< HEAD
        return jsonResponse({ error: 'Unable to save wellbeing log' }, 500, undefined, req);
=======
        return jsonResponse(
          { error: 'Unable to save wellbeing log' },
          500,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }

      return jsonResponse(
        {
          log: {
            id: saved.id,
            logDate: saved.log_date,
            moodScore: saved.mood_score,
            sleepHours: Number(saved.sleep_hours),
            stressLevel: saved.stress_level,
            energyLevel: saved.energy_level,
            adaptiveQuestion: saved.adaptive_question,
            adaptiveScore: saved.adaptive_score,
            reflectionNote: returnedReflectionNote,
            lateNightStudyStreak: saved.late_night_study_streak,
            skippedSessionsCount: saved.skipped_sessions_count,
            crisisKeywordFlagged: saved.crisis_keyword_flagged,
            createdAt: saved.created_at,
          },
          crisisKeywordFlagged,
        },
<<<<<<< HEAD
        crisisKeywordFlagged,
      }, 200, undefined, req);
=======
        200,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    return jsonResponse({ error: 'Unsupported action' }, 400, undefined, req);
  } catch (err) {
    console.error(
      '[wellbeing-log] error:',
      err instanceof Error ? err.message : 'unknown',
    );
<<<<<<< HEAD
    return jsonResponse({ error: 'Internal server error' }, 500, undefined, req);
=======
    return jsonResponse(
      { error: 'Internal server error' },
      500,
      undefined,
      req,
    );
>>>>>>> 66acf41 (4th commit)
  }
});
