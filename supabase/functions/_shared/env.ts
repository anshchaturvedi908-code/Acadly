/**
 * Strict server-side environment loaders for Supabase Edge Functions.
 * Fails fast on missing secrets so keys are never silently defaulted or hardcoded.
 */

export interface SupabaseEnv {
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  readonly supabaseServiceRoleKey: string;
}

export interface AiEnv {
  readonly aiProviderApiKey: string;
  readonly aiProviderBaseUrl: string;
  readonly aiModelName: string;
}

export interface LiveKitEnv {
  readonly livekitUrl: string;
  readonly livekitHttpUrl: string;
  readonly livekitApiKey: string;
  readonly livekitApiSecret: string;
}

function readDenoEnv(name: string): string | undefined {
  const denoGlobal = (
    globalThis as {
      Deno?: { env?: { get(key: string): string | undefined } };
    }
  ).Deno;
  return denoGlobal?.env?.get(name)?.trim();
}

function requireEnv(name: string): string {
  const value = readDenoEnv(name);
  if (!value) {
    throw new Error(`Missing required Edge Function environment variable: ${name}`);
  }
  return value;
}

function optionalEnv(name: string, fallback: string): string {
  const value = readDenoEnv(name);
  return value && value.length > 0 ? value : fallback;
}

let cachedSupabaseEnv: SupabaseEnv | null = null;
let cachedAiEnv: AiEnv | null = null;
let cachedLiveKitEnv: LiveKitEnv | null = null;

export function getSupabaseEnv(): SupabaseEnv {
  if (cachedSupabaseEnv) {
    return cachedSupabaseEnv;
  }

  cachedSupabaseEnv = {
    supabaseUrl: requireEnv('SUPABASE_URL'),
    supabaseAnonKey: requireEnv('SUPABASE_ANON_KEY'),
    supabaseServiceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  };
  return cachedSupabaseEnv;
}

export function getAiEnv(): AiEnv {
  if (cachedAiEnv) {
    return cachedAiEnv;
  }

  cachedAiEnv = {
    aiProviderApiKey: requireEnv('AI_PROVIDER_API_KEY'),
    aiProviderBaseUrl: optionalEnv(
      'AI_PROVIDER_BASE_URL',
      'https://generativelanguage.googleapis.com/v1beta/openai',
    ),
    aiModelName: optionalEnv('AI_MODEL_NAME', 'gemini-3.5-flash-lite'),
  };
  return cachedAiEnv;
}

export function getLiveKitEnv(): LiveKitEnv {
  if (cachedLiveKitEnv) {
    return cachedLiveKitEnv;
  }

  const livekitUrl = requireEnv('LIVEKIT_URL');
  const livekitHttpUrl = livekitUrl
    .replace(/^wss:\/\//i, 'https://')
    .replace(/^ws:\/\//i, 'http://')
    .replace(/\/+$/, '');

  cachedLiveKitEnv = {
    livekitUrl,
    livekitHttpUrl,
    livekitApiKey: requireEnv('LIVEKIT_API_KEY'),
    livekitApiSecret: requireEnv('LIVEKIT_API_SECRET'),
  };
  return cachedLiveKitEnv;
}

export function getWellbeingEncryptionKey(): string {
  return requireEnv('WELLBEING_ENCRYPTION_KEY');
}

export function getPreviousWellbeingEncryptionKey(): string | null {
<<<<<<< HEAD
  const value = Deno.env.get('WELLBEING_ENCRYPTION_KEY_PREV')?.trim();
  return value && value.length > 0 ? value : null;
}

export function getAllowedCorsOrigins(): string[] {
  const raw = Deno.env.get('ALLOWED_ORIGINS')?.trim();
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
=======
  const val = readDenoEnv('WELLBEING_ENCRYPTION_KEY_PREVIOUS');
  return val && val.length > 0 ? val : null;
>>>>>>> 66acf41 (4th commit)
}

export function getEdgeEnv(): SupabaseEnv & AiEnv {
  return {
    ...getSupabaseEnv(),
    ...getAiEnv(),
  };
}
