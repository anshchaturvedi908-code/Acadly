import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { getSupabaseEnv } from './env.ts';

/**
 * Creates a user-scoped Supabase client that forwards the caller's JWT.
 * All queries run under the caller's RLS policies.
 */
export function createUserSupabaseClient(authHeader: string): SupabaseClient {
  const env = getSupabaseEnv();
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    global: {
      headers: { Authorization: authHeader },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Creates a privileged admin client for background/server-only tasks.
 * NEVER return raw auth.users PII (email, phone, metadata) from responses.
 */
export function createAdminSupabaseClient(): SupabaseClient {
  const env = getSupabaseEnv();
  return createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
