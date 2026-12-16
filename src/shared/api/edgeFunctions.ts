import { supabase } from './supabase';

/**
 * Rich error carrying HTTP status and sanitized safe-user-message metadata
 * so React Query retry logic and `redactErrorForUser` behave accurately.
 */
export class EdgeFunctionError extends Error {
  readonly status: number;
  readonly isSafeUserMessage: boolean;

  constructor(message: string, status = 500, isSafeUserMessage = false) {
    super(message);
    this.name = 'EdgeFunctionError';
    this.status = status;
    this.isSafeUserMessage = isSafeUserMessage;
  }
}

async function parseErrorContext(
  context: unknown,
): Promise<{ message?: string; status?: number; isJsonError?: boolean }> {
  if (!context || typeof context !== 'object') {
    return {};
  }

  const responseLike = context as {
    status?: number;
    clone?: () => { json?: () => Promise<unknown>; text?: () => Promise<string> };
    json?: () => Promise<unknown>;
    text?: () => Promise<string>;
  };
  const status =
    typeof responseLike.status === 'number' ? responseLike.status : undefined;

  try {
    const jsonReader =
      typeof responseLike.clone === 'function'
        ? responseLike.clone()
        : responseLike;
    const textReader =
      typeof responseLike.clone === 'function'
        ? responseLike.clone()
        : null;

<<<<<<< HEAD
    if (typeof reader.json === 'function') {
      const payload = (await reader.json()) as { error?: unknown } | null;
      if (payload && typeof payload.error === 'string' && payload.error.trim()) {
        return {
          message: payload.error.trim(),
          status,
          isJsonError: true,
        };
=======
    if (typeof jsonReader.json === 'function') {
      const payload = (await jsonReader.json()) as {
        error?: unknown;
        message?: unknown;
        msg?: unknown;
        error_description?: unknown;
      } | null;

      const candidates = [
        payload?.error,
        payload?.message,
        payload?.msg,
        payload?.error_description,
      ];
      for (const candidate of candidates) {
        if (typeof candidate === 'string' && candidate.trim()) {
          return { message: candidate.trim(), status };
        }
      }
    }

    const fallbackReader = textReader ?? responseLike;
    if (typeof fallbackReader.text === 'function') {
      const text = (await fallbackReader.text()).trim();
      if (text) {
        return { message: text.slice(0, 200), status };
>>>>>>> 66acf41 (4th commit)
      }
    }
  } catch {
    // Non-JSON response bodies (e.g., gateway/proxy plain text) are never marked client-safe
  }

  return { status, isJsonError: false };
}

/**
 * Invokes a Supabase Edge Function and extracts HTTP status + JSON `{ error }`
 * details from non-2xx responses instead of discarding them behind the generic
 * Supabase FunctionsHttpError message.
 */
export async function invokeEdgeFunction<T>(
  functionName: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke<
    T & { error?: string }
  >(functionName, { body });

  if (error) {
    const { message: extractedMsg, status, isJsonError } =
      await parseErrorContext((error as { context?: unknown }).context);
    const resolvedStatus = status ?? 500;
    const isClientSafe =
      Boolean(isJsonError) &&
      resolvedStatus >= 400 &&
      resolvedStatus < 500 &&
      resolvedStatus !== 401 &&
      Boolean(extractedMsg);

    throw new EdgeFunctionError(
      extractedMsg ?? error.message ?? 'Request failed',
      resolvedStatus,
      isClientSafe,
    );
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new EdgeFunctionError(String(data.error), 400, true);
  }

  if (!data) {
    throw new EdgeFunctionError('Empty response from server', 502, false);
  }

  return data;
}
