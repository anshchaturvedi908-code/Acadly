import type { TutorThreadTarget } from '../types';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(value?: string | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export type TutorScopePayload =
  | { sessionId: string }
  | { threadId: string }
  | Record<string, never>;

/**
 * Extracts a single validated UUID target for React Query keying without
 * mixing `sessionId` and `threadId` scopes.
 */
export function resolveTutorTargetId(
  target?: string | TutorThreadTarget,
): string | null {
  if (!target) {
    return null;
  }
  if (typeof target === 'string') {
    return isValidUuid(target) ? target.trim() : null;
  }

  const rawSessionId =
    'sessionId' in target && target.sessionId ? target.sessionId.trim() : null;
  const rawThreadId =
    'threadId' in target && target.threadId ? target.threadId.trim() : null;

  if (rawSessionId && rawThreadId) {
    return null;
  }
  const candidate = rawSessionId ?? rawThreadId;
  return candidate && isValidUuid(candidate) ? candidate : null;
}

/**
 * Enforces `study_ai_messages_single_scope_check`: builds an Edge Function
 * scope payload carrying strictly EITHER `sessionId` OR `threadId` (never both).
 */
export function buildTutorScopePayload(
  target?: string | TutorThreadTarget,
): TutorScopePayload {
  if (!target) {
    return {};
  }
  if (typeof target === 'string') {
    return isValidUuid(target) ? { sessionId: target.trim() } : {};
  }

  const sessionId =
    'sessionId' in target && isValidUuid(target.sessionId)
      ? target.sessionId.trim()
      : null;
  const threadId =
    'threadId' in target && isValidUuid(target.threadId)
      ? target.threadId.trim()
      : null;

  if (sessionId && threadId) {
    throw new Error(
      'Tutor target cannot specify both sessionId and threadId.',
    );
  }
  if (sessionId) {
    return { sessionId };
  }
  if (threadId) {
    return { threadId };
  }
  return {};
}
