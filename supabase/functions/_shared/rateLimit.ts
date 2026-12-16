import { jsonResponse } from './cors.ts';
import { createAdminSupabaseClient } from './supabaseClient.ts';

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retry_after: number;
}

/**
 * Enforces an atomic per-user sliding-window rate limit in PostgreSQL.
 * Fails CLOSED (HTTP 503) if the rate-limit RPC is unavailable so expensive
 * endpoints cannot be abused during transient DB failures.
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
<<<<<<< HEAD
    // Fail closed so transient DB issues never permit unbounded LLM/API abuse
    console.error('[rateLimit] check failed:', error?.message ?? 'no data');
    return jsonResponse(
      { error: 'Service temporarily unavailable. Please try again shortly.' },
      503,
      { 'Retry-After': '10' },
      req,
=======
    console.error('[rateLimit] check failed:', error?.message ?? 'no data');
    return jsonResponse(
      { error: 'Service busy. Please try again in a few seconds.' },
      503,
      { 'Retry-After': '10' },
>>>>>>> 66acf41 (4th commit)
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

/**
 * Refunds a single quota slot if an upstream AI provider fails before returning
 * a usable completion so users are not penalized for transient 502/timeout errors.
 */
export async function refundRateLimit(
  userId: string,
  endpoint: string,
): Promise<void> {
  try {
    const adminClient = createAdminSupabaseClient();
    await adminClient.rpc('refund_rate_limit', {
      p_user_id: userId,
      p_endpoint: endpoint,
    });
  } catch {
    // Non-fatal best-effort refund
  }
}
