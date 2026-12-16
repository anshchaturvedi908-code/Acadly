import { fetchAiChatCompletion } from '../_shared/aiClient.ts';
import {
<<<<<<< HEAD
  handleCorsPreflight,
=======
>>>>>>> 66acf41 (4th commit)
  isUuid,
  jsonResponse,
  parseJsonBody,
  preflightResponse,
} from '../_shared/cors.ts';
<<<<<<< HEAD
import { getEdgeEnv } from '../_shared/env.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import {
  sanitizeForLlmPrompt,
  sanitizePlainText,
} from '../_shared/sanitize.ts';
import { createUserSupabaseClient } from '../_shared/supabaseClient.ts';
=======
import { enforceRateLimit, refundRateLimit } from '../_shared/rateLimit.ts';
import { sanitizePlainText } from '../_shared/sanitize.ts';
import {
  createAdminSupabaseClient,
  createUserSupabaseClient,
} from '../_shared/supabaseClient.ts';
import {
  buildTutorMessages,
  resolveSessionStudyContext,
  type StoredTutorMessage,
  TUTOR_HISTORY_LIST_LIMIT,
  TUTOR_MEMORY_LIMIT,
} from '../_shared/tutorConversation.ts';
>>>>>>> 66acf41 (4th commit)

interface StudyAIChatPayload {
  action?: 'ask' | 'history';
  prompt?: string;
  sessionId?: string | null;
  threadId?: string | null;
}

type TutorThreadScope =
  | { kind: 'session'; sessionId: string }
  | { kind: 'thread'; threadId: string }
  | { kind: 'standalone' };

const RATE_LIMIT_ENDPOINT = 'study-ai-chat';

function parseThreadScope(
  body: StudyAIChatPayload,
): { scope: TutorThreadScope } | { error: string } {
  const hasSessionId = body.sessionId !== undefined && body.sessionId !== null;
  const hasThreadId = body.threadId !== undefined && body.threadId !== null;

  if (hasSessionId && !isUuid(body.sessionId)) {
    return { error: 'Invalid sessionId' };
  }
  if (hasThreadId && !isUuid(body.threadId)) {
    return { error: 'Invalid threadId' };
  }
  if (hasSessionId && hasThreadId) {
    return { error: 'Provide either sessionId or threadId, not both' };
  }

  if (hasSessionId) {
    return {
      scope: { kind: 'session', sessionId: (body.sessionId as string).trim() },
    };
  }
  if (hasThreadId) {
    return {
      scope: { kind: 'thread', threadId: (body.threadId as string).trim() },
    };
  }
  return { scope: { kind: 'standalone' } };
}

async function fetchScopedTutorMessages(
  supabase: ReturnType<typeof createUserSupabaseClient>,
  userId: string,
  scope: TutorThreadScope,
  limit: number,
): Promise<{
  data: StoredTutorMessage[] | null;
  error: { message: string } | null;
}> {
  let query = supabase
    .from('study_ai_messages')
    .select('id, role, content, created_at')
    .eq('user_id', userId);

  if (scope.kind === 'session') {
    query = query.eq('session_id', scope.sessionId);
  } else if (scope.kind === 'thread') {
    query = query.is('session_id', null).eq('thread_id', scope.threadId);
  } else {
    query = query.is('session_id', null).is('thread_id', null);
  }

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);

  if (error) {
    return { data: null, error };
  }

  return {
    data: [...((data ?? []) as StoredTutorMessage[])].reverse(),
    error: null,
  };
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
      return jsonResponse(
        { error: 'Missing or invalid authorization token' },
        401,
        undefined,
        req,
      );
    }

    const supabase = createUserSupabaseClient(authHeader);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401, undefined, req);
<<<<<<< HEAD
    }

    const rateLimitRes = await enforceRateLimit(
      user.id,
      'study-ai-chat',
      30,
      600,
      req,
    );
    if (rateLimitRes) {
      return rateLimitRes;
=======
>>>>>>> 66acf41 (4th commit)
    }

    const parsedBody = await parseJsonBody<StudyAIChatPayload>(req);
    if ('errorResponse' in parsedBody) {
      return parsedBody.errorResponse;
    }
    const body = parsedBody.data;

    const scopeResult = parseThreadScope(body);
    if ('error' in scopeResult) {
      return jsonResponse({ error: scopeResult.error }, 400, undefined, req);
    }
    const threadScope = scopeResult.scope;
    const scopedSessionId =
      threadScope.kind === 'session' ? threadScope.sessionId : null;
    const scopedThreadId =
      threadScope.kind === 'thread' ? threadScope.threadId : null;

    if (body.action === 'history') {
      const { data: messages, error: msgErr } = await fetchScopedTutorMessages(
        supabase,
        user.id,
        threadScope,
        TUTOR_HISTORY_LIST_LIMIT,
      );

      if (msgErr) {
        return jsonResponse(
          { error: 'Unable to load tutor history' },
          500,
          undefined,
          req,
        );
      }
      return jsonResponse(
<<<<<<< HEAD
        { error: 'Prompt must be between 1 and 4000 characters' },
        400,
=======
        {
          messages: messages ?? [],
          sessionId: scopedSessionId,
          threadId: scopedThreadId,
        },
        200,
>>>>>>> 66acf41 (4th commit)
        undefined,
        req,
      );
    }

    const rawPrompt =
      typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const cleanQuestionText = sanitizePlainText(rawPrompt, 4000);
    if (!rawPrompt || rawPrompt.length > 4000 || !cleanQuestionText) {
      return jsonResponse(
        { error: 'Prompt must be between 1 and 4000 characters' },
        400,
        undefined,
        req,
      );
    }

    const adminClient = createAdminSupabaseClient();
    let validatedSessionId: string | null = null;
    let sessionContextSnippet = '';

<<<<<<< HEAD
    if (body.sessionId !== undefined && body.sessionId !== null) {
      if (!isUuid(body.sessionId)) {
        return jsonResponse({ error: 'Invalid sessionId' }, 400, undefined, req);
      }
      const sid = body.sessionId.trim();
      const { data: sessionRow, error: sessionErr } = await supabase
=======
    if (threadScope.kind === 'session') {
      // First verify ownership through the RLS-authenticated user client because
      // raw `study_context` column SELECT is revoked from `authenticated`.
      const { data: ownedSession, error: ownershipErr } = await supabase
>>>>>>> 66acf41 (4th commit)
        .from('study_ai_sessions')
        .select('id')
        .eq('id', threadScope.sessionId)
        .maybeSingle();

      if (ownershipErr || !ownedSession) {
        return jsonResponse(
          { error: 'Study session not found' },
          404,
          undefined,
          req,
        );
      }

      const { data: sessionRow, error: sessionErr } = await adminClient
        .from('study_ai_sessions')
        .select(
          'id, source_type, source_file_name, study_context, context_expires_at, status',
        )
        .eq('id', ownedSession.id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (sessionErr || !sessionRow) {
<<<<<<< HEAD
        return jsonResponse({ error: 'Study session not found' }, 404, undefined, req);
=======
        return jsonResponse(
          { error: 'Study session not found' },
          404,
          undefined,
          req,
        );
>>>>>>> 66acf41 (4th commit)
      }

      const contextResolution = resolveSessionStudyContext({
        studyContext: sessionRow.study_context,
        contextExpiresAt: sessionRow.context_expires_at,
        status: sessionRow.status,
        sourceType: sessionRow.source_type,
        sourceFileName: sessionRow.source_file_name,
      });

      if (!contextResolution.ok) {
        return jsonResponse(
          { error: contextResolution.errorMessage },
          410,
          undefined,
          req,
        );
      }

      validatedSessionId = sessionRow.id;
      sessionContextSnippet = contextResolution.snippet;
    }

<<<<<<< HEAD
    const prompt = sanitizeForLlmPrompt(rawPrompt, 4000);

    // Fetch ONLY non-PII public_profiles fields for context (never email/phone)
    const { data: profile, error: profileError } = await supabase
      .from('public_profiles')
      .select('id, display_name, study_niche')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      return jsonResponse({ error: 'Unable to load learner context' }, 500, undefined, req);
=======
    const rateLimitRes = await enforceRateLimit(
      user.id,
      RATE_LIMIT_ENDPOINT,
      30,
      600,
    );
    if (rateLimitRes) {
      return rateLimitRes;
>>>>>>> 66acf41 (4th commit)
    }

    const [profileResult, memoryResult] = await Promise.all([
      supabase
        .from('public_profiles')
        .select('id, display_name, study_niche')
        .eq('id', user.id)
        .maybeSingle(),
      fetchScopedTutorMessages(
        supabase,
        user.id,
        threadScope,
        TUTOR_MEMORY_LIMIT,
      ),
    ]);

    if (profileResult.error) {
      await refundRateLimit(user.id, RATE_LIMIT_ENDPOINT);
      return jsonResponse(
        { error: 'Unable to load learner context' },
        500,
        undefined,
        req,
      );
    }

    if (memoryResult.error) {
      console.error(
        '[study-ai-chat] history memory load warning:',
        memoryResult.error.message,
      );
    }

    const studyNiche = profileResult.data?.study_niche ?? 'General';
    const messages = buildTutorMessages({
      studyNiche,
      historyRows: memoryResult.data ?? [],
      currentQuestion: cleanQuestionText,
      sessionContextSnippet,
    });

    let aiResponse: Response;
    try {
      aiResponse = await fetchAiChatCompletion(
        {
          messages,
          temperature: 0.4,
        },
        20_000,
      );
    } catch {
      await refundRateLimit(user.id, RATE_LIMIT_ENDPOINT);
      return jsonResponse(
        { error: 'AI service timed out' },
        502,
        undefined,
        req,
      );
    }

    if (!aiResponse.ok) {
<<<<<<< HEAD
      return jsonResponse({ error: 'AI service unavailable' }, 502, undefined, req);
=======
      await refundRateLimit(user.id, RATE_LIMIT_ENDPOINT);
      return jsonResponse(
        { error: 'AI service unavailable' },
        502,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    let completion: {
      choices?: Array<{ message?: { content?: string } }>;
    };
<<<<<<< HEAD
    const rawReply = completion.choices?.[0]?.message?.content?.trim();
    const reply = rawReply ? sanitizePlainText(rawReply, 8000) : '';

    if (!reply) {
      return jsonResponse({ error: 'Empty response from AI provider' }, 502, undefined, req);
    }

    return jsonResponse({
      reply,
      sessionId: validatedSessionId,
    }, 200, undefined, req);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error('[study-ai-chat] error:', message);
    return jsonResponse({ error: 'Internal server error' }, 500, undefined, req);
=======
    try {
      completion = (await aiResponse.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
    } catch {
      await refundRateLimit(user.id, RATE_LIMIT_ENDPOINT);
      return jsonResponse(
        { error: 'Invalid response from AI provider' },
        502,
        undefined,
        req,
      );
    }
    const reply = sanitizePlainText(
      completion.choices?.[0]?.message?.content?.trim() ?? '',
      15_000,
    );

    if (!reply) {
      await refundRateLimit(user.id, RATE_LIMIT_ENDPOINT);
      return jsonResponse(
        { error: 'Empty response from AI provider' },
        502,
        undefined,
        req,
      );
    }

    const nowMs = Date.now();
    const { error: insertError } = await adminClient
      .from('study_ai_messages')
      .insert([
        {
          session_id: validatedSessionId,
          thread_id: scopedThreadId,
          user_id: user.id,
          role: 'user',
          content: cleanQuestionText,
          created_at: new Date(nowMs).toISOString(),
        },
        {
          session_id: validatedSessionId,
          thread_id: scopedThreadId,
          user_id: user.id,
          role: 'assistant',
          content: reply,
          created_at: new Date(nowMs + 1).toISOString(),
        },
      ]);

    if (insertError) {
      console.error(
        '[study-ai-chat] message persistence error:',
        insertError.message,
      );
    }

    return jsonResponse(
      {
        reply,
        sessionId: validatedSessionId,
        threadId: scopedThreadId,
      },
      200,
      undefined,
      req,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error('[study-ai-chat] error:', message);
    return jsonResponse(
      { error: 'Internal server error' },
      500,
      undefined,
      req,
    );
>>>>>>> 66acf41 (4th commit)
  }
});
