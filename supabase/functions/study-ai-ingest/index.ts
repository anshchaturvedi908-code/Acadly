import {
  corsHeaders,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { sanitizePlainText } from '../_shared/sanitize.ts';
import { createUserSupabaseClient } from '../_shared/supabaseClient.ts';

interface IngestPayload {
  durationMinutes?: number;
  subjectTopic?: string;
  pastedNotes?: string;
  fileStoragePath?: string;
  fileName?: string;
  mimeType?: string;
}

const MAX_CONTEXT_CHARS = 30_000;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
]);

function decodePdfLiteralString(raw: string): string {
  // Handle UTF-16BE BOM (\xFE\xFF) strings produced by some PDF generators
  if (
    raw.length >= 4 &&
    raw.charCodeAt(0) === 0xfe &&
    raw.charCodeAt(1) === 0xff
  ) {
    let out = '';
    for (let i = 2; i + 1 < raw.length; i += 2) {
      const code = (raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1);
      if (code >= 32 || code === 10 || code === 9) {
        out += String.fromCharCode(code);
      }
    }
    return out;
  }

  return raw
    .replace(/\\([0-7]{1,3})/g, (_m, oct: string) =>
      String.fromCharCode(Number.parseInt(oct, 8)),
    )
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, ' ')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractPdfOperators(content: string): string[] {
  const chunks: string[] = [];
  const textBlockRegex = /BT([\s\S]*?)ET/g;
  let blockMatch: RegExpExecArray | null;

  while ((blockMatch = textBlockRegex.exec(content)) !== null) {
    const block = blockMatch[1];
    const stringRegex = /\(([^()]*|\\[()])*\)/g;
    let strMatch: RegExpExecArray | null;
    while ((strMatch = stringRegex.exec(block)) !== null) {
      const cleaned = decodePdfLiteralString(strMatch[0].slice(1, -1)).trim();
      if (cleaned.length > 0) {
        chunks.push(cleaned);
      }
    }
  }
  return chunks;
}

async function tryInflateStream(bytes: Uint8Array): Promise<string | null> {
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      await writer.write(bytes);
      await writer.close();
      const buffer = await new Response(ds.readable).arrayBuffer();
      return new TextDecoder('latin1').decode(buffer);
    } catch {
      // Try next compression format
    }
  }
  return null;
}

/**
 * Extracts readable text from plain UTF-8 text files or PDF byte payloads.
 */
async function extractTextFromFile(
  blob: Blob,
  mimeType?: string,
  fileName?: string,
): Promise<string> {
  const isPdf =
    mimeType === 'application/pdf' ||
    fileName?.toLowerCase().endsWith('.pdf');

  if (!isPdf) {
    return (await blob.text()).trim();
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const collected: string[] = [...extractPdfOperators(latin1)];

  // Attempt inflating FlateDecode PDF streams for compressed PDFs
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let streamCount = 0;

  while ((match = streamRegex.exec(latin1)) !== null && streamCount < 60) {
    streamCount += 1;
    const headerMatch = match[0].match(/^stream\r?\n/);
    const startOffset = match.index + (headerMatch ? headerMatch[0].length : 7);
    const endOffset = startOffset + match[1].length;
    const streamBytes = bytes.slice(startOffset, endOffset);
    const inflated = await tryInflateStream(streamBytes);
    if (inflated) {
      collected.push(...extractPdfOperators(inflated));
    }
  }

  const joined = collected
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (joined.length >= 40) {
    return joined;
  }

  // Fallback for ASCII text fragments if PDF lacks standard text operators
  const asciiMatches = latin1.match(/[A-Za-z0-9.,;:!?'"()\- ]{12,}/g) ?? [];
  return asciiMatches
    .filter(
      (segment) =>
        !segment.includes('endobj') && !segment.includes('FlateDecode'),
    )
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  let fileStoragePathToCleanup: string | null = null;
  let userClientForCleanup: ReturnType<typeof createUserSupabaseClient> | null =
    null;

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const userClient = createUserSupabaseClient(authHeader);
    userClientForCleanup = userClient;
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const rateLimitRes = await enforceRateLimit(
      user.id,
      'study-ai-ingest',
      10,
      3600,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    const parsedBody = await parseJsonBody<IngestPayload>(req);
    if ('errorResponse' in parsedBody) {
      return parsedBody.errorResponse;
    }
    const body = parsedBody.data;
    const durationMinutes = Number(body.durationMinutes ?? 25);

    if (
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 5 ||
      durationMinutes > 180
    ) {
      return jsonResponse(
        { error: 'Study duration must be between 5 and 180 minutes' },
        400,
      );
    }

    const subjectTopic =
      typeof body.subjectTopic === 'string'
        ? sanitizePlainText(body.subjectTopic, 160) || null
        : null;
    const pastedNotes =
      typeof body.pastedNotes === 'string'
        ? sanitizePlainText(body.pastedNotes, MAX_CONTEXT_CHARS) || null
        : null;
    const fileStoragePath =
      typeof body.fileStoragePath === 'string'
        ? body.fileStoragePath.trim() || null
        : null;
    const fileName =
      typeof body.fileName === 'string'
        ? sanitizePlainText(body.fileName, 255) || null
        : null;

    if (!subjectTopic && !pastedNotes && !fileStoragePath) {
      return jsonResponse(
        {
          error:
            'Provide a subject/topic, pasted notes, or an uploaded PDF/text file',
        },
        400,
      );
    }

    if (
      body.mimeType &&
      typeof body.mimeType === 'string' &&
      !ALLOWED_MIME_TYPES.has(body.mimeType)
    ) {
      return jsonResponse(
        { error: 'Only PDF, plain text, and Markdown files are supported' },
        400,
      );
    }

    let extractedFileText = '';
    let sourceType: 'topic' | 'notes' | 'file' = 'topic';

    if (fileStoragePath) {
      // Strictly verify caller owns the uploaded storage prefix and no traversal
      if (
        !fileStoragePath.startsWith(`${user.id}/`) ||
        fileStoragePath.includes('..')
      ) {
        return jsonResponse({ error: 'Forbidden file path' }, 403);
      }

      fileStoragePathToCleanup = fileStoragePath;
      const { data: blob, error: downloadError } = await userClient.storage
        .from('study-materials')
        .download(fileStoragePath);

      if (downloadError || !blob) {
        return jsonResponse(
          { error: 'Unable to read uploaded study file' },
          400,
        );
      }

      extractedFileText = sanitizePlainText(
        await extractTextFromFile(blob, body.mimeType, fileName ?? undefined),
        MAX_CONTEXT_CHARS,
      );
      sourceType = 'file';
    } else if (pastedNotes) {
      sourceType = 'notes';
    }

    const contextSections: string[] = [];
    if (subjectTopic) {
      contextSections.push(`Subject / Topic: ${subjectTopic}`);
    }
    if (pastedNotes) {
      contextSections.push(`Study Notes:\n${pastedNotes}`);
    }
    if (extractedFileText) {
      contextSections.push(
        `Uploaded Document (${fileName ?? 'material'}):\n${extractedFileText}`,
      );
    }

    const combinedContext = contextSections
      .join('\n\n')
      .slice(0, MAX_CONTEXT_CHARS);

    if (combinedContext.trim().length < 3) {
      return jsonResponse(
        { error: 'Could not extract readable study content from input' },
        400,
      );
    }

    const { data: profile } = await userClient
      .from('public_profiles')
      .select('study_niche')
      .eq('id', user.id)
      .maybeSingle();

    const studyNiche = profile?.study_niche ?? 'Other';
    const title =
      subjectTopic ??
      fileName?.replace(/\.[^.]+$/, '') ??
      (pastedNotes ? pastedNotes.slice(0, 60) : 'Focus Study Session');

    const nowMs = Date.now();
    const startedAt = new Date(nowMs).toISOString();
    const endsAt = new Date(nowMs + durationMinutes * 60_000).toISOString();
    const contextExpiresAt = new Date(
      nowMs + (durationMinutes + 1440) * 60_000,
    ).toISOString();

    const { data: session, error: insertError } = await userClient
      .from('study_ai_sessions')
      .insert({
        user_id: user.id,
        title: title.slice(0, 120),
        study_niche: studyNiche,
        duration_minutes: durationMinutes,
        subject_topic: subjectTopic,
        source_type: sourceType,
        source_file_name: fileName,
        study_context: combinedContext,
        context_expires_at: contextExpiresAt,
        status: 'active',
        started_at: startedAt,
        ends_at: endsAt,
      })
      .select(
        'id, title, study_niche, duration_minutes, subject_topic, source_type, source_file_name, status, started_at, ends_at, quiz_score, weak_areas, created_at',
      )
      .single();

    if (insertError || !session) {
      return jsonResponse({ error: 'Failed to create study session' }, 500);
    }

    return jsonResponse({ session });
  } catch (err) {
    console.error(
      '[study-ai-ingest] error:',
      err instanceof Error ? err.message : 'unknown',
    );
    return jsonResponse({ error: 'Internal server error' }, 500);
  } finally {
    if (fileStoragePathToCleanup && userClientForCleanup) {
      await userClientForCleanup.storage
        .from('study-materials')
        .remove([fileStoragePathToCleanup])
        .catch(() => undefined);
    }
  }
});
