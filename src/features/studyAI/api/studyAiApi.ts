import { supabase } from '@shared/api';

import type {
  FocusPreferences,
  GeneratedQuizResponse,
  PickedStudyFile,
  QuizQuestionAnswerInput,
  QuizSubmissionResult,
  StartStudySessionInput,
  StudySessionSummary,
} from '../types';

const SESSION_SUMMARY_COLUMNS =
  'id, title, study_niche, duration_minutes, subject_topic, source_type, source_file_name, status, started_at, ends_at, completed_at, quiz_score, weak_areas, created_at' as const;

const DEFAULT_WHITELIST = ['phone', 'messages', 'calculator', 'emergency'];

async function invokeStudyFunction<T>(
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

async function uploadTemporaryStudyFile(
  userId: string,
  file: PickedStudyFile,
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storagePath = `${userId}/${Date.now()}-${safeName}`;

  const response = await fetch(file.uri);
  const arrayBuffer = await response.arrayBuffer();

  const { error } = await supabase.storage
    .from('study-materials')
    .upload(storagePath, arrayBuffer, {
      contentType: file.mimeType || 'application/pdf',
      upsert: false,
    });

  if (error) {
    throw new Error('Failed to upload study file');
  }

  return storagePath;
}

export async function createStudySessionWithMaterial(
  userId: string,
  input: StartStudySessionInput,
): Promise<StudySessionSummary> {
  let fileStoragePath: string | undefined;
  let fileName: string | undefined;
  let mimeType: string | undefined;

  if (input.sourceType === 'file' && input.file) {
    fileStoragePath = await uploadTemporaryStudyFile(userId, input.file);
    fileName = input.file.name;
    mimeType = input.file.mimeType;
  }

  const res = await invokeStudyFunction<{ session: StudySessionSummary }>(
    'study-ai-ingest',
    {
      durationMinutes: input.durationMinutes,
      subjectTopic: input.subjectTopic?.trim() || undefined,
      pastedNotes:
        input.sourceType === 'notes' ? input.pastedNotes?.trim() : undefined,
      fileStoragePath,
      fileName,
      mimeType,
    },
  );

  return res.session;
}

export async function fetchStudySessions(
  userId: string,
): Promise<StudySessionSummary[]> {
  const { data, error } = await supabase
    .from('study_ai_sessions')
    .select(SESSION_SUMMARY_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) {
    throw error;
  }

  return data ?? [];
}

export async function fetchStudySessionById(
  sessionId: string,
): Promise<StudySessionSummary | null> {
  const { data, error } = await supabase
    .from('study_ai_sessions')
    .select(SESSION_SUMMARY_COLUMNS)
    .eq('id', sessionId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export async function generatePostSessionQuiz(
  sessionId: string,
): Promise<GeneratedQuizResponse> {
  return invokeStudyFunction<GeneratedQuizResponse>('study-ai-quiz', {
    action: 'generate',
    sessionId,
  });
}

export async function submitPostSessionQuiz(
  sessionId: string,
  answers: Record<string, QuizQuestionAnswerInput>,
): Promise<QuizSubmissionResult> {
  return invokeStudyFunction<QuizSubmissionResult>('study-ai-quiz', {
    action: 'submit',
    sessionId,
    answers,
  });
}

export async function fetchFocusPreferences(
  userId: string,
): Promise<FocusPreferences> {
  const { data, error } = await supabase
    .from('focus_mode_preferences')
    .select('user_id, whitelisted_apps, strict_mode_enabled, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (data) {
    return data;
  }

  return {
    user_id: userId,
    whitelisted_apps: DEFAULT_WHITELIST,
    strict_mode_enabled: true,
    updated_at: new Date().toISOString(),
  };
}

export async function saveFocusPreferences(
  userId: string,
  whitelistedApps: string[],
  strictModeEnabled: boolean,
): Promise<FocusPreferences> {
  const normalized = Array.from(new Set([...whitelistedApps, 'emergency']));

  const { data, error } = await supabase
    .from('focus_mode_preferences')
    .upsert(
      {
        user_id: userId,
        whitelisted_apps: normalized,
        strict_mode_enabled: strictModeEnabled,
      },
      { onConflict: 'user_id' },
    )
    .select('user_id, whitelisted_apps, strict_mode_enabled, updated_at')
    .single();

  if (error) {
    throw error;
  }

  return data;
}
