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
): Promise<{ message?: string; status?: number }> {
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
    const reader =
      typeof responseLike.clone === 'function'
        ? responseLike.clone()
        : responseLike;

    if (typeof reader.json === 'function') {
      const payload = (await reader.json()) as { error?: unknown } | null;
      if (payload && typeof payload.error === 'string' && payload.error.trim()) {
        return { message: payload.error.trim(), status };
      }
    }
  } catch {
    try {
      const reader =
        typeof responseLike.clone === 'function'
          ? responseLike.clone()
          : responseLike;
      if (typeof reader.text === 'function') {
        const text = (await reader.text()).trim();
        if (text) {
          return { message: text.slice(0, 200), status };
        }
      }
    } catch {
      // Ignore unreadable body
    }
  }

  return { status };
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
    const { message: extractedMsg, status } = await parseErrorContext(
      (error as { context?: unknown }).context,
    );
    const resolvedStatus = status ?? 500;
    const isClientSafe =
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
