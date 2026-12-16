import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system';

import { EdgeFunctionError, invokeEdgeFunction, supabase } from '@shared/api';
<<<<<<< HEAD
import { isUuid } from '@shared/security';
=======
import { isValidUuid } from '@shared/security';
>>>>>>> 66acf41 (4th commit)

import type {
  AskStudyTutorResponse,
  FocusPreferences,
  GeneratedQuizResponse,
  PickedStudyFile,
  QuizQuestionAnswerInput,
  QuizSubmissionResult,
  StartStudySessionInput,
  StudySessionSummary,
  TutorChatMessage,
  TutorThreadTarget,
} from '../types';
import {
  MAX_STUDY_UPLOAD_BYTES,
} from '../utils/pickStudyDocument';
import {
  buildTutorScopePayload,
  resolveTutorTargetId,
} from '../utils/tutorScope';

const SESSION_SUMMARY_COLUMNS =
  'id, title, study_niche, duration_minutes, subject_topic, source_type, source_file_name, status, started_at, ends_at, completed_at, quiz_score, weak_areas, created_at' as const;

const DEFAULT_WHITELIST = ['phone', 'messages', 'calculator', 'emergency'];
<<<<<<< HEAD
const ALLOWED_WHITELIST_IDS = new Set([
  'phone',
  'messages',
  'calculator',
  'emergency',
  'clock',
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
=======
const MAX_UPLOAD_BYTES = MAX_STUDY_UPLOAD_BYTES;
>>>>>>> 66acf41 (4th commit)

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const binary = globalThis.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readPickedFileBytes(
  file: PickedStudyFile,
): Promise<Uint8Array | ArrayBuffer> {
  if (typeof file.size === 'number') {
    if (file.size <= 0) {
      throw new EdgeFunctionError('Selected study file is empty.', 400, true);
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new EdgeFunctionError(
        'Study file must be 10 MB or smaller.',
        400,
        true,
      );
    }
  }

  try {
    const info = await FileSystem.getInfoAsync(file.uri);
    if (info.exists && 'size' in info && typeof info.size === 'number') {
      if (info.size <= 0) {
        throw new EdgeFunctionError('Selected study file is empty.', 400, true);
      }
      if (info.size > MAX_UPLOAD_BYTES) {
        throw new EdgeFunctionError(
          'Study file must be 10 MB or smaller.',
          400,
          true,
        );
      }
    }
  } catch (err) {
    if (err instanceof EdgeFunctionError) {
      throw err;
    }
  }

  try {
    const response = await fetch(file.uri);
    return await response.arrayBuffer();
  } catch {
    const base64 = await FileSystem.readAsStringAsync(file.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return base64ToUint8Array(base64);
  }
}

async function uploadTemporaryStudyFile(
  userId: string,
  file: PickedStudyFile,
): Promise<string> {
  const bytes = await readPickedFileBytes(file);
  if (bytes.byteLength === 0) {
    throw new EdgeFunctionError('Selected study file is empty.', 400, true);
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new EdgeFunctionError(
      'Study file must be 10 MB or smaller.',
      400,
      true,
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storagePath = `${userId}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from('study-materials')
    .upload(storagePath, bytes, {
      contentType: file.mimeType || 'application/pdf',
      upsert: false,
    });

  if (error) {
    throw new EdgeFunctionError('Failed to upload study file', 502, true);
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

  try {
    const res = await invokeEdgeFunction<{ session: StudySessionSummary }>(
      'study-ai-ingest',
      {
        mode: 'sprint',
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
  } catch (err) {
    if (fileStoragePath) {
      await supabase.storage
        .from('study-materials')
        .remove([fileStoragePath])
        .catch(() => undefined);
    }
    throw err;
  }
}

/**
 * Uploads a PDF/TXT/MD document to private `study-materials/<uid>/...` and
 * ingests it into a timer-free `tutor_only` session for immediate AI doubts.
 */
export async function createTutorDocumentSession(
  userId: string,
  file: PickedStudyFile,
): Promise<StudySessionSummary> {
  const fileStoragePath = await uploadTemporaryStudyFile(userId, file);

  try {
    const res = await invokeEdgeFunction<{ session: StudySessionSummary }>(
      'study-ai-ingest',
      {
        mode: 'tutor_only',
        fileStoragePath,
        fileName: file.name,
        mimeType: file.mimeType,
      },
    );

    return res.session;
  } catch (err) {
    await supabase.storage
      .from('study-materials')
      .remove([fileStoragePath])
      .catch(() => undefined);
    throw err;
  }
}

export async function abandonStudySession(
  sessionId: string,
<<<<<<< HEAD
  _userId: string,
): Promise<void> {
  if (!isUuid(sessionId)) {
    throw new EdgeFunctionError('Invalid study session ID.', 400, true);
  }

  const { error } = await supabase.rpc('abandon_study_session', {
    p_session_id: sessionId.trim(),
=======
  _userId?: string,
): Promise<void> {
  if (!isValidUuid(sessionId)) {
    return;
  }

  const { error } = await supabase.rpc('abandon_study_session', {
    p_session_id: sessionId,
  });

  if (error) {
    throw error;
  }
}

export async function finishStudySessionTimer(
  sessionId: string,
): Promise<void> {
  if (!isValidUuid(sessionId)) {
    return;
  }

  const { error } = await supabase.rpc('finish_study_session_timer', {
    p_session_id: sessionId,
>>>>>>> 66acf41 (4th commit)
  });

  if (error) {
    throw error;
  }
}

export async function fetchStudySessions(
  userId: string,
  limit = 20,
): Promise<StudySessionSummary[]> {
  const { data, error } = await supabase
    .from('study_ai_sessions')
    .select(SESSION_SUMMARY_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return data ?? [];
}

export async function fetchStudySessionById(
  sessionId: string,
): Promise<StudySessionSummary | null> {
<<<<<<< HEAD
  if (!isUuid(sessionId)) {
=======
  if (!isValidUuid(sessionId)) {
>>>>>>> 66acf41 (4th commit)
    return null;
  }

  const { data, error } = await supabase
    .from('study_ai_sessions')
    .select(SESSION_SUMMARY_COLUMNS)
    .eq('id', sessionId.trim())
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export function generateTutorThreadId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return Crypto.randomUUID();
}

export { resolveTutorTargetId };

export async function fetchStudyTutorHistory(
  target: string | TutorThreadTarget,
): Promise<TutorChatMessage[]> {
  const scopePayload = buildTutorScopePayload(target);
  if (Object.keys(scopePayload).length === 0) {
    return [];
  }
  const res = await invokeEdgeFunction<{ messages: TutorChatMessage[] }>(
    'study-ai-chat',
    {
      action: 'history',
      ...scopePayload,
    },
  );
  return res.messages ?? [];
}

export async function askStudyTutor(
  prompt: string,
  target?: string | TutorThreadTarget,
): Promise<AskStudyTutorResponse> {
  const scopePayload = buildTutorScopePayload(target);
  return invokeEdgeFunction<AskStudyTutorResponse>('study-ai-chat', {
    action: 'ask',
    prompt,
    ...scopePayload,
  });
}

export async function generatePostSessionQuiz(
  sessionId: string,
): Promise<GeneratedQuizResponse> {
  if (!isUuid(sessionId)) {
    throw new EdgeFunctionError('Invalid study session ID.', 400, true);
  }

  return invokeEdgeFunction<GeneratedQuizResponse>('study-ai-quiz', {
    action: 'generate',
    sessionId: sessionId.trim(),
  });
}

export async function submitPostSessionQuiz(
  sessionId: string,
  answers: Record<string, QuizQuestionAnswerInput>,
): Promise<QuizSubmissionResult> {
  if (!isUuid(sessionId)) {
    throw new EdgeFunctionError('Invalid study session ID.', 400, true);
  }

  return invokeEdgeFunction<QuizSubmissionResult>('study-ai-quiz', {
    action: 'submit',
    sessionId: sessionId.trim(),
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
  const filtered = whitelistedApps.filter((id) => ALLOWED_WHITELIST_IDS.has(id));
  const normalized = Array.from(new Set([...filtered, 'emergency']));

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
