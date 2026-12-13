export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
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
        errorResponse: jsonResponse({ error: 'Invalid JSON object payload' }, 400),
      };
    }
    return { data: parsed as T };
  } catch {
    return {
      errorResponse: jsonResponse({ error: 'Malformed JSON request body' }, 400),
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
