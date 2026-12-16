<<<<<<< HEAD
import { getAllowedCorsOrigins } from './env.ts';

=======
>>>>>>> 66acf41 (4th commit)
const BASE_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
};

<<<<<<< HEAD
const LOCAL_DEV_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function isOriginAllowed(origin: string): boolean {
  const configured = getAllowedCorsOrigins();
  if (configured.length > 0) {
    return configured.includes(origin);
  }
  // When ALLOWED_ORIGINS is unset, allow only local development origins for Expo Web
  return LOCAL_DEV_ORIGIN_REGEX.test(origin);
}

export function buildCorsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('Origin')?.trim();
  if (!origin) {
    return { ...BASE_CORS_HEADERS };
  }

  if (!isOriginAllowed(origin)) {
    return {
      ...BASE_CORS_HEADERS,
      Vary: 'Origin',
    };
  }

  return {
    ...BASE_CORS_HEADERS,
    'Access-Control-Allow-Origin': origin,
    Vary: 'Origin',
  };
}

export function handleCorsPreflight(req: Request): Response {
  const origin = req.headers.get('Origin')?.trim();
  if (origin && !isOriginAllowed(origin)) {
    return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
      status: 403,
      headers: {
        ...buildCorsHeaders(req),
        'Content-Type': 'application/json; charset=utf-8',
      },
    });
  }
  return new Response('ok', { headers: buildCorsHeaders(req) });
=======
function resolveAllowedOrigin(req?: Request): string | null {
  const denoEnv = (
    globalThis as { Deno?: { env?: { get(key: string): string | undefined } } }
  ).Deno?.env;
  const configured = denoEnv?.get('ALLOWED_ORIGIN')?.trim();
  const reqOrigin = req?.headers.get('Origin')?.trim();

  if (configured) {
    if (configured === '*') {
      return '*';
    }
    const allowedList = configured
      .split(',')
      .map((item: string) => item.trim());
    if (reqOrigin && allowedList.includes(reqOrigin)) {
      return reqOrigin;
    }
    return allowedList[0] ?? null;
  }

  // Native iOS/Android clients omit Origin; allow local Expo web dev origins safely
  if (reqOrigin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin)) {
    return reqOrigin;
  }
  return null;
}

export function getCorsHeaders(req?: Request): Record<string, string> {
  const origin = resolveAllowedOrigin(req);
  if (origin) {
    return { ...BASE_CORS_HEADERS, 'Access-Control-Allow-Origin': origin };
  }
  return { ...BASE_CORS_HEADERS };
>>>>>>> 66acf41 (4th commit)
}

export const corsHeaders: Record<string, string> = {
  ...BASE_CORS_HEADERS,
};

<<<<<<< HEAD
=======
// Support standard RFC 4122/9562 UUID versions (v1-v8)
>>>>>>> 66acf41 (4th commit)
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function preflightResponse(req?: Request): Response {
  return new Response('ok', { headers: getCorsHeaders(req) });
}

export function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>,
  req?: Request,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
<<<<<<< HEAD
      ...buildCorsHeaders(req),
=======
      ...getCorsHeaders(req),
>>>>>>> 66acf41 (4th commit)
      ...(extraHeaders ?? {}),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Safely parses a JSON request body, returning a clean 400 response when empty
 * or malformed instead of leaking a 500 Internal Server Error.
 */
export async function parseJsonBody<T>(
  req: Request,
): Promise<{ data: T } | { errorResponse: Response }> {
  try {
    const parsed = (await req.json()) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        errorResponse: jsonResponse({ error: 'Invalid JSON object payload' }, 400, undefined, req),
      };
    }
    return { data: parsed as T };
  } catch {
    return {
      errorResponse: jsonResponse({ error: 'Malformed JSON request body' }, 400, undefined, req),
    };
  }
}

/**
 * Strips optional ```json ... ``` markdown code fences around LLM JSON output.
 */
export function stripMarkdownCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  return match?.[1] ? match[1].trim() : trimmed;
}
