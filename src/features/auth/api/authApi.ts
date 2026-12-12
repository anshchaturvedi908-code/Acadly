import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

import { queryClient, supabase } from '@shared/api';
import { getClientEnv } from '@shared/config/env';
import {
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

export interface SignUpResult {
  requiresEmailConfirmation: boolean;
}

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

/**
 * Completes a Supabase Auth session from an OAuth, email-confirmation, or
 * password-recovery callback URL (supporting both PKCE `code` and hash tokens).
 */
export async function processAuthCallbackUrl(url: string): Promise<boolean> {
  const env = getClientEnv();
  if (!isTrustedRedirectUri(url, env.appScheme)) {
    return false;
  }

  const parsedUrl = new URL(url);
  const authCode = parsedUrl.searchParams.get('code');

  if (authCode) {
    const { error } = await supabase.auth.exchangeCodeForSession(authCode);
    if (error) {
      throw error;
    }
    return true;
  }

  const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));
  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token');

  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) {
      throw error;
    }
    return true;
  }

  const authError =
    parsedUrl.searchParams.get('error_description') ??
    hashParams.get('error_description');
  if (authError) {
    throw new Error(authError);
  }

  return false;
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
    return { cancelled: true };
  }

  const handled = await processAuthCallbackUrl(result.url);
  if (!handled) {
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
  const { error } = await supabase.auth.signOut();
  // Always clear cached user queries immediately on sign out
  queryClient.clear();
  if (error) {
    throw error;
  }
}
