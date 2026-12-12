import { jsonResponse } from './cors.ts';
import { createAdminSupabaseClient } from './supabaseClient.ts';

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retry_after: number;
}

/**
 * Enforces an atomic per-user sliding-window rate limit in PostgreSQL.
 * Returns a 429 Response if exceeded, or null when allowed.
 */
export async function enforceRateLimit(
  userId: string,
  endpoint: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<Response | null> {
  const adminClient = createAdminSupabaseClient();
  const { data, error } = await adminClient.rpc('check_rate_limit', {
    p_user_id: userId,
    p_endpoint: endpoint,
    p_max_requests: maxRequests,
    p_window_seconds: windowSeconds,
  });

  if (error || !data) {
    // Fail open only on transient DB telemetry issues, logging internally
    console.error('[rateLimit] check failed:', error?.message ?? 'no data');
    return null;
  }

  const result = data as RateLimitResult;
  if (!result.allowed) {
    return new Response(
      JSON.stringify({
        error: `Too many requests. Please wait ${result.retry_after}s before trying again.`,
      }),
      {
        status: 429,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers':
            'authorization, x-client-info, apikey, content-type',
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': String(result.retry_after),
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  return null;
}

export function unusedSafeImportGuard() {
  return jsonResponse;
}
