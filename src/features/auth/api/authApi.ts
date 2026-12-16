import type { EmailOtpType } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

import { queryClient, supabase } from '@shared/api';
import { getClientEnv } from '@shared/config/env';
import {
  emailSchema,
  forgotPasswordSchema,
  isTrustedRedirectUri,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
  type ForgotPasswordInput,
  type SignInInput,
  type SignUpInput,
  type UpdatePasswordInput,
} from '@shared/security';

WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = 'google' | 'apple';

export interface AuthProviderAvailability {
  google: boolean;
  apple: boolean;
}

export async function fetchAuthProviderAvailability(): Promise<AuthProviderAvailability> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);
  try {
    const env = getClientEnv();
    const res = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
      method: 'GET',
      headers: { apikey: env.supabaseAnonKey },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { google: false, apple: false };
    }
    const data = (await res.json()) as {
      external?: { google?: unknown; apple?: unknown };
    };
    return {
      google: data?.external?.google === true,
      apple: data?.external?.apple === true,
    };
  } catch {
    return { google: false, apple: false };
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface SignUpResult {
  requiresEmailConfirmation: boolean;
}

export interface AuthCallbackResult {
  handled: boolean;
  isRecovery: boolean;
}

const VALID_EMAIL_OTP_TYPES = new Set<string>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

// Deduplicates simultaneous Linking events & openAuthSessionAsync results so a
// single-use PKCE authorization code is never exchanged twice.
const inFlightCallbacks = new Map<string, Promise<AuthCallbackResult>>();
const completedCallbacks = new Map<string, number>();

function getTrustedAuthRedirectUri(): string {
  const env = getClientEnv();
  const fallbackUri = `${env.appScheme}://auth/callback`;

  try {
    const redirectTo = makeRedirectUri({
      scheme: env.appScheme,
      path: 'auth/callback',
      native: fallbackUri,
    });

    if (isTrustedRedirectUri(redirectTo, env.appScheme)) {
      return redirectTo;
    }
  } catch {
    // Fall back to explicit custom scheme URI if Expo Constants manifest is unavailable
  }

  return fallbackUri;
}

async function executeAuthCallback(url: string): Promise<AuthCallbackResult> {
  const parsedUrl = new URL(url);
  const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));
  const callbackType =
    parsedUrl.searchParams.get('type') ?? hashParams.get('type');
  const isRecovery = callbackType === 'recovery';

  const authError =
    parsedUrl.searchParams.get('error_description') ??
    hashParams.get('error_description') ??
    parsedUrl.searchParams.get('error') ??
    hashParams.get('error');

  if (authError) {
    throw new Error(authError);
  }

  const authCode = parsedUrl.searchParams.get('code');
  if (authCode) {
    const { error } = await supabase.auth.exchangeCodeForSession(authCode);
    if (error) {
      throw error;
    }
    return { handled: true, isRecovery };
  }

  const tokenHash =
    parsedUrl.searchParams.get('token_hash') ?? hashParams.get('token_hash');
  if (tokenHash && callbackType && VALID_EMAIL_OTP_TYPES.has(callbackType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: callbackType as EmailOtpType,
    });
    if (error) {
      throw error;
    }
    return { handled: true, isRecovery };
  }

  return { handled: false, isRecovery: false };
}

function isRecoveryCallbackUrl(url: string): boolean {
  try {
    const parsedUrl = new URL(url);
    const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));
    return (
      (parsedUrl.searchParams.get('type') ?? hashParams.get('type')) ===
      'recovery'
    );
  } catch {
    return false;
  }
}

/**
 * Completes a Supabase Auth session from an OAuth, email-confirmation, OTP
 * `token_hash`, or password-recovery callback URL safely and idempotently.
 */
function isRecoveryCallbackUrl(url: string): boolean {
  try {
    const parsedUrl = new URL(url);
    const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));
    const callbackType =
      parsedUrl.searchParams.get('type') ?? hashParams.get('type');
    return callbackType === 'recovery';
  } catch {
    return false;
  }
}

export async function processAuthCallbackUrl(
  url: string,
): Promise<AuthCallbackResult> {
  const env = getClientEnv();
  if (!isTrustedRedirectUri(url, env.appScheme)) {
    return { handled: false, isRecovery: false };
  }

  const completedAt = completedCallbacks.get(url);
  if (completedAt && Date.now() - completedAt < 15_000) {
    return { handled: true, isRecovery: isRecoveryCallbackUrl(url) };
  }

  const existing = inFlightCallbacks.get(url);
  if (existing) {
    return existing;
  }

  const promise = executeAuthCallback(url)
    .then((result) => {
      if (result.handled) {
        completedCallbacks.set(url, Date.now());
        if (completedCallbacks.size > 20) {
          const firstKey = completedCallbacks.keys().next().value;
          if (firstKey) {
            completedCallbacks.delete(firstKey);
          }
        }
      }
      return result;
    })
    .finally(() => {
      inFlightCallbacks.delete(url);
    });

  inFlightCallbacks.set(url, promise);
  return promise;
}

export async function signInWithEmail(input: SignInInput): Promise<void> {
  const parsed = signInSchema.parse(input);
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.email,
    password: parsed.password,
  });

  if (error) {
    throw error;
  }
}

export async function signUpWithEmail(input: SignUpInput): Promise<SignUpResult> {
  const parsed = signUpSchema.parse(input);
  const redirectTo = getTrustedAuthRedirectUri();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.email,
    password: parsed.password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        display_name: parsed.displayName,
        study_niche: parsed.studyNiche,
      },
    },
  });

  if (error) {
    throw error;
  }

  return {
    requiresEmailConfirmation: !data.session,
  };
}

export async function resendConfirmationEmail(email: string): Promise<void> {
  const cleanEmail = emailSchema.parse(email);
  const redirectTo = getTrustedAuthRedirectUri();

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: cleanEmail,
    options: { emailRedirectTo: redirectTo },
  });

  if (error) {
    throw error;
  }
}

export async function signInWithOAuthProvider(
  provider: OAuthProvider,
): Promise<{ cancelled: boolean }> {
  const redirectTo = getTrustedAuthRedirectUri();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams:
        provider === 'google'
          ? { access_type: 'offline', prompt: 'consent' }
          : undefined,
    },
  });

  if (error) {
    throw error;
  }
  if (!data?.url) {
    throw new Error('OAuth initialization failed');
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success' || !result.url) {
    // On Android Custom Tabs, Linking listener may process redirect before browser resolves
    const { data: sessionCheck } = await supabase.auth.getSession();
    if (sessionCheck.session?.user?.id) {
      return { cancelled: false };
    }
    return { cancelled: true };
  }

  const callbackResult = await processAuthCallbackUrl(result.url);
  if (!callbackResult.handled) {
    throw new Error('OAuth callback did not return a valid session');
  }

  return { cancelled: false };
}

export async function requestPasswordReset(
  input: ForgotPasswordInput,
): Promise<void> {
  const parsed = forgotPasswordSchema.parse(input);
  const redirectTo = getTrustedAuthRedirectUri();

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.email, {
    redirectTo,
  });

  if (error) {
    throw error;
  }
}

export async function updateUserPassword(
  input: UpdatePasswordInput,
): Promise<void> {
  const parsed = updatePasswordSchema.parse(input);

  const { error } = await supabase.auth.updateUser({
    password: parsed.password,
  });

  if (error) {
    throw error;
  }
}

export async function signOutUser(): Promise<void> {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      await supabase.auth.signOut({ scope: 'local' });
    }
  } catch {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  } finally {
    // Always clear cached user queries immediately on sign out
    queryClient.clear();
  }
}
