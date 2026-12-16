import { getDocument, VerbosityLevel } from 'npm:pdfjs-serverless@2.1.2';

import {
<<<<<<< HEAD
  handleCorsPreflight,
=======
>>>>>>> 66acf41 (4th commit)
  jsonResponse,
  parseJsonBody,
  preflightResponse,
} from '../_shared/cors.ts';
import {
  DocumentExtractionError,
  extractStudyDocumentText,
  MAX_EXTRACTED_DOCUMENT_CHARS,
} from '../_shared/documentExtractor.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { sanitizePlainText } from '../_shared/sanitize.ts';
import {
  createAdminSupabaseClient,
  createUserSupabaseClient,
} from '../_shared/supabaseClient.ts';

interface IngestPayload {
  mode?: 'sprint' | 'tutor_only';
  durationMinutes?: number;
  subjectTopic?: string;
  pastedNotes?: string;
  fileStoragePath?: string;
  fileName?: string;
  mimeType?: string;
}

const MAX_CONTEXT_CHARS = MAX_EXTRACTED_DOCUMENT_CHARS;
const TUTOR_ONLY_CONTEXT_TTL_MS = 4 * 60 * 60_000;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
]);

function isSafeUserStoragePath(path: string, userId: string): boolean {
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return false;
  }
  if (
    !path.startsWith(`${userId}/`) ||
    !decoded.startsWith(`${userId}/`) ||
    path.includes('..') ||
    decoded.includes('..') ||
    path.includes('\\') ||
    decoded.includes('\\') ||
    path.includes('//') ||
    decoded.includes('//')
  ) {
    return false;
  }
<<<<<<< HEAD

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
    // Linear-time parenthesis depth scanner (avoids ReDoS from nested quantifiers)
    let i = 0;
    while (i < block.length) {
      if (block[i] !== '(') {
        i += 1;
        continue;
      }
      let depth = 1;
      let j = i + 1;
      while (j < block.length && depth > 0) {
        if (block[j] === '\\') {
          j += 2;
          continue;
        }
        if (block[j] === '(') {
          depth += 1;
        } else if (block[j] === ')') {
          depth -= 1;
        }
        j += 1;
      }
      if (depth === 0) {
        const cleaned = decodePdfLiteralString(block.slice(i + 1, j - 1)).trim();
        if (cleaned.length > 0) {
          chunks.push(cleaned);
        }
      }
      i = j;
    }
  }
  return chunks;
}

const MAX_INFLATED_BYTES_PER_STREAM = 512 * 1024;
const MAX_TOTAL_INFLATED_BYTES = 2 * 1024 * 1024;

async function tryInflateStream(
  bytes: Uint8Array,
  maxBytes: number,
): Promise<{ text: string; byteLength: number } | null> {
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      void writer.write(bytes).then(() => writer.close()).catch(() => undefined);

      const reader = ds.readable.getReader();
      const parts: Uint8Array[] = [];
      let total = 0;

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return null;
        }
        parts.push(value);
      }

      const merged = new Uint8Array(total);
      let offset = 0;
      for (const part of parts) {
        merged.set(part, offset);
        offset += part.byteLength;
      }

      return {
        text: new TextDecoder('latin1').decode(merged),
        byteLength: total,
      };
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

  // Attempt inflating FlateDecode PDF streams with strict byte/stream limits
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let streamCount = 0;
  let totalInflatedBytes = 0;

  while (
    (match = streamRegex.exec(latin1)) !== null &&
    streamCount < 40 &&
    totalInflatedBytes < MAX_TOTAL_INFLATED_BYTES
  ) {
    streamCount += 1;
    const headerMatch = match[0].match(/^stream\r?\n/);
    const startOffset = match.index + (headerMatch ? headerMatch[0].length : 7);
    const endOffset = startOffset + match[1].length;
    const streamBytes = bytes.slice(startOffset, endOffset);
    const remainingBudget = Math.min(
      MAX_INFLATED_BYTES_PER_STREAM,
      MAX_TOTAL_INFLATED_BYTES - totalInflatedBytes,
    );
    const inflated = await tryInflateStream(streamBytes, remainingBudget);
    if (inflated) {
      totalInflatedBytes += inflated.byteLength;
      collected.push(...extractPdfOperators(inflated.text));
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
=======
  return true;
>>>>>>> 66acf41 (4th commit)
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

  let fileStoragePathToCleanup: string | null = null;
  let adminClientForCleanup: ReturnType<typeof createAdminSupabaseClient> | null =
    null;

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
<<<<<<< HEAD
=======
    }

    const adminClient = createAdminSupabaseClient();
    adminClientForCleanup = adminClient;

    const parsedBody = await parseJsonBody<IngestPayload>(req);
    if ('errorResponse' in parsedBody) {
      return parsedBody.errorResponse;
    }
    const body = parsedBody.data;

    const rawFilePath =
      typeof body.fileStoragePath === 'string'
        ? body.fileStoragePath.trim() || null
        : null;
    if (rawFilePath && isSafeUserStoragePath(rawFilePath, user.id)) {
      // Register validated path BEFORE rate-limit/validation checks so early
      // failures still purge temporary uploaded files reliably in finally.
      fileStoragePathToCleanup = rawFilePath;
>>>>>>> 66acf41 (4th commit)
    }

    const rateLimitRes = await enforceRateLimit(
      user.id,
      'study-ai-ingest',
      10,
      3600,
      req,
    );
    if (rateLimitRes) {
      return rateLimitRes;
    }

    if (
      body.mode !== undefined &&
      body.mode !== 'sprint' &&
      body.mode !== 'tutor_only'
    ) {
      return jsonResponse(
        { error: 'Unsupported study ingest mode' },
        400,
        undefined,
        req,
      );
    }

    const isTutorOnly = body.mode === 'tutor_only';
    const durationMinutes = isTutorOnly
      ? 25
      : Number(body.durationMinutes ?? 25);
    if (
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 5 ||
      durationMinutes > 180
    ) {
      return jsonResponse(
        { error: 'Study duration must be between 5 and 180 minutes' },
        400,
        undefined,
        req,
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
    const fileStoragePath = rawFilePath;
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
        undefined,
        req,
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
        undefined,
        req,
      );
    }

    let extractedFileText = '';
    let sourceType: 'topic' | 'notes' | 'file' = 'topic';

    if (fileStoragePath) {
<<<<<<< HEAD
      const safeStoragePathPattern = new RegExp(
        `^${user.id}/[A-Za-z0-9._-]{1,120}$`,
      );
      if (
        !safeStoragePathPattern.test(fileStoragePath) ||
        fileStoragePath.includes('..')
      ) {
=======
      if (!isSafeUserStoragePath(fileStoragePath, user.id)) {
>>>>>>> 66acf41 (4th commit)
        return jsonResponse({ error: 'Forbidden file path' }, 403, undefined, req);
      }

      // Check stored object metadata size BEFORE downloading into Edge Function RAM
      const objectLeafName = fileStoragePath.slice(user.id.length + 1);
      const { data: listedObjects } = await adminClient.storage
        .from('study-materials')
        .list(user.id, { search: objectLeafName, limit: 10 });
      const matchingObj = (listedObjects ?? []).find(
        (obj) => obj.name === objectLeafName,
      );
      const reportedSize = Number(matchingObj?.metadata?.size ?? 0);
      if (reportedSize > MAX_UPLOAD_BYTES) {
        return jsonResponse(
          { error: 'Study file must be 10 MB or smaller' },
          413,
          undefined,
          req,
        );
      }

      const { data: blob, error: downloadError } = await adminClient.storage
        .from('study-materials')
        .download(fileStoragePath);

      if (downloadError || !blob) {
        return jsonResponse(
          { error: 'Unable to read uploaded study file' },
          400,
          undefined,
          req,
        );
      }

      if (blob.size > MAX_UPLOAD_BYTES) {
        return jsonResponse(
          { error: 'Study file must be 10 MB or smaller' },
          413,
          undefined,
          req,
        );
      }

      const fileBytes = new Uint8Array(await blob.arrayBuffer());
      extractedFileText = await extractStudyDocumentText({
        bytes: fileBytes,
        mimeType: body.mimeType,
        fileName,
        maxChars: MAX_CONTEXT_CHARS,
        openPdfDocument: (data) =>
          getDocument({
            data,
            verbosity: VerbosityLevel.ERRORS,
            isEvalSupported: false,
            useSystemFonts: true,
            useWasm: false,
            disableFontFace: true,
          }),
      });
      sourceType = 'file';
    } else if (pastedNotes) {
      sourceType = 'notes';
    }

    const contextSections: string[] = [];
    if (subjectTopic) {
      contextSections.push(`Subject/Topic: ${subjectTopic}`);
    }
    if (pastedNotes) {
      contextSections.push(`Study Notes:\n${pastedNotes}`);
    }
    if (extractedFileText) {
      contextSections.push(`Extracted Document Content:\n${extractedFileText}`);
    }

    const studyContext = contextSections
      .join('\n\n')
      .trim()
      .slice(0, MAX_CONTEXT_CHARS);

    if (studyContext.length < 2) {
      return jsonResponse(
        {
          error:
            'Could not extract readable study content from the provided input or file.',
        },
        400,
        undefined,
        req,
      );
    }

    const { data: profile } = await adminClient
      .from('profiles')
      .select('study_niche')
      .eq('id', user.id)
      .maybeSingle();

    const studyNiche = profile?.study_niche ?? 'Other';
    const derivedTitle = sanitizePlainText(
      subjectTopic ||
        fileName?.replace(/\.[^.]+$/, '') ||
        pastedNotes?.split(/\r?\n/)[0] ||
        `${studyNiche} Focus Sprint`,
      120,
    );

    const nowMs = Date.now();
    const startedAt = isTutorOnly ? null : new Date(nowMs).toISOString();
    const endsAt = isTutorOnly
      ? null
      : new Date(nowMs + durationMinutes * 60_000).toISOString();
    const contextExpiresAt = new Date(
      isTutorOnly
        ? nowMs + TUTOR_ONLY_CONTEXT_TTL_MS
        : nowMs + (durationMinutes + 120) * 60_000,
    ).toISOString();

<<<<<<< HEAD
    const adminClient = createAdminSupabaseClient();
=======
>>>>>>> 66acf41 (4th commit)
    const { data: session, error: insertError } = await adminClient
      .from('study_ai_sessions')
      .insert({
        user_id: user.id,
        title: derivedTitle || `${studyNiche} Focus Sprint`,
        study_niche: studyNiche,
        duration_minutes: durationMinutes,
        subject_topic: subjectTopic,
        source_type: sourceType,
        source_file_name: fileName,
        study_context: studyContext,
        context_expires_at: contextExpiresAt,
        status: isTutorOnly ? 'setup' : 'active',
        started_at: startedAt,
        ends_at: endsAt,
      })
      .select(
        'id, title, study_niche, duration_minutes, subject_topic, source_type, source_file_name, status, started_at, ends_at, quiz_score, weak_areas, created_at',
      )
      .single();

    if (insertError || !session) {
<<<<<<< HEAD
      return jsonResponse({ error: 'Failed to create study session' }, 500, undefined, req);
=======
      return jsonResponse(
        { error: 'Failed to create study session' },
        500,
        undefined,
        req,
      );
>>>>>>> 66acf41 (4th commit)
    }

    return jsonResponse({ session }, 200, undefined, req);
  } catch (err) {
    if (err instanceof DocumentExtractionError) {
      return jsonResponse({ error: err.message }, err.status, undefined, req);
    }
    console.error(
      '[study-ai-ingest] error:',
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
  } finally {
    if (fileStoragePathToCleanup && adminClientForCleanup) {
      await adminClientForCleanup.storage
        .from('study-materials')
        .remove([fileStoragePathToCleanup])
        .catch(() => undefined);
    }
  }
});
