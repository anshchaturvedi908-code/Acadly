import { jsonResponse } from './cors.ts';
import { createAdminSupabaseClient } from './supabaseClient.ts';

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retry_after: number;
}

/**
 * Enforces an atomic per-user sliding-window rate limit in PostgreSQL.
 * Returns a 429 Response (with full CORS headers and Retry-After) if exceeded,
 * or null when allowed.
 */
export async function enforceRateLimit(
  userId: string,
  endpoint: string,
  maxRequests: number,
  windowSeconds: number,
  req?: Request,
): Promise<Response | null> {
  const adminClient = createAdminSupabaseClient();
  const { data, error } = await adminClient.rpc('check_rate_limit', {
    p_user_id: userId,
    p_endpoint: endpoint,
    p_max_requests: maxRequests,
    p_window_seconds: windowSeconds,
  });

  if (error || !data) {
    // Fail closed so transient DB issues never permit unbounded LLM/API abuse
    console.error('[rateLimit] check failed:', error?.message ?? 'no data');
    return jsonResponse(
      { error: 'Service temporarily unavailable. Please try again shortly.' },
      503,
      { 'Retry-After': '10' },
      req,
    );
  }

  const result = data as RateLimitResult;
  if (!result.allowed) {
    return jsonResponse(
      {
        error: `Too many requests. Please wait ${result.retry_after}s before trying again.`,
      },
      429,
      { 'Retry-After': String(result.retry_after) },
      req,
    );
  }

  return null;
}
