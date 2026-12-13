import { z } from 'zod';

const isDevMode = (): boolean => typeof __DEV__ !== 'undefined' && __DEV__;

const clientEnvSchema = z.object({
  supabaseUrl: z
    .string()
    .url('EXPO_PUBLIC_SUPABASE_URL must be a valid URL')
    .refine(
      (url) =>
        url.startsWith('https://') ||
        (isDevMode() &&
          (url.startsWith('http://localhost:') ||
            url.startsWith('http://127.0.0.1:'))),
      'EXPO_PUBLIC_SUPABASE_URL must use HTTPS in production',
    ),
  supabaseAnonKey: z
    .string()
    .min(20, 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or EXPO_PUBLIC_SUPABASE_ANON_KEY) is missing or invalid'),
  appScheme: z.string().min(2).default('studysync'),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;

let cachedEnv: ClientEnv | null = null;

/**
 * Validated public client configuration.
 * Secrets (service_role keys, AI keys, OAuth secrets) must NEVER be exposed here.
 */
export function getClientEnv(): ClientEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const publicKey =
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

  const parsed = clientEnvSchema.safeParse({
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: publicKey,
    appScheme: process.env.EXPO_PUBLIC_APP_SCHEME || 'studysync',
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(
      `Invalid client environment configuration. Copy .env.example to .env and verify values. (${details})`,
    );
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
