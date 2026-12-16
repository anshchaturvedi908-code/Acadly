import { z } from 'zod';

export const STUDY_NICHES = [
  'Engineering',
  'Medical',
  'UPSC',
  'Coding',
  'Finance',
  'Law',
  'Other',
] as const;

export type StudyNiche = (typeof STUDY_NICHES)[number];

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Enter a valid email address')
  .max(254, 'Email is too long')
  .transform((value) => value.toLowerCase());

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, 'Display name must be at least 2 characters')
  .max(50, 'Display name must be at most 50 characters')
  .regex(
    /^[\p{L}\p{M}\p{N}\s.'_-]+$/u,
    'Display name can only use letters, numbers, spaces, dots, apostrophes, underscores, or hyphens',
  );

export const studyNicheSchema = z.enum(STUDY_NICHES, {
  errorMap: () => ({ message: 'Select a valid study niche' }),
});

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value?: string | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isUuid(value?: string | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isValidUuid(value?: string | null): value is string {
  return isUuid(value);
}

const PRIVATE_OR_LOCAL_HOST_REGEX =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|0\.|\[::1\]|.*\.local$|.*\.internal$)/i;
const IP_LITERAL_REGEX = /^(\d{1,3}\.){3}\d{1,3}$|^\[.*\]$/;
const VALID_PUBLIC_DOMAIN_REGEX = /^[a-z0-9.-]+\.[a-z]{2,}$/i;

/**
 * Verifies an external image or resource URL strictly uses HTTPS with a public
 * domain hostname (blocking credentials, IP literals, and loopback/LAN hosts).
 */
export function isHttpsUrl(url?: string | null): url is string {
  if (!url) {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      IP_LITERAL_REGEX.test(host) ||
      PRIVATE_OR_LOCAL_HOST_REGEX.test(host) ||
      !VALID_PUBLIC_DOMAIN_REGEX.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const avatarUrlSchema = z
  .string()
  .trim()
  .max(500, 'Avatar URL must be at most 500 characters')
  .url('Avatar URL must be a valid URL')
  .refine((url) => isHttpsUrl(url), 'Avatar URL must use a valid HTTPS URL without embedded credentials')
  .refine(
    (url) => isHttpsUrl(url),
    'Avatar URL must use HTTPS with a public domain',
  )
  .nullable()
  .optional();

export const aiTutorNameSchema = z
  .string()
  .trim()
  .min(1, 'AI tutor name cannot be empty')
  .max(50, 'AI tutor name must be at most 50 characters');

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
  studyNiche: studyNicheSchema,
});

export const profileUpdateSchema = z.object({
  display_name: displayNameSchema,
  study_niche: studyNicheSchema,
  avatar_url: avatarUrlSchema,
  ai_tutor_name: aiTutorNameSchema.optional(),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const updatePasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>;

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF]/g;
const HTML_TAG_REGEX = /<\/?[a-zA-Z!/?][^>]*>?/g;

function isDevMode(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__;
}

/**
 * Verifies an external image or resource URL strictly uses HTTPS.
 */
export function isHttpsUrl(url?: string | null): url is string {
  if (!url || url.trim().length > 500) {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

/**
 * Strips control characters, zero-width evasion chars, and HTML tags (closed
 * or unclosed) while preserving benign math comparisons like "x < 5".
 */
export function sanitizePlainText(input: string, maxLength = 4000): string {
  return input
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(ZERO_WIDTH_REGEX, '')
    .replace(HTML_TAG_REGEX, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates OAuth redirect URIs against trusted application schemes and callback path.
 */
export function isTrustedRedirectUri(uri: string, expectedScheme: string): boolean {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol === `${expectedScheme}:`) {
      return parsed.hostname === 'auth' && parsed.pathname === '/callback';
    }
    if (
      isDevMode() &&
      (parsed.protocol === 'exp:' ||
        parsed.protocol === `exp+${expectedScheme}:`)
    ) {
      return (
        parsed.pathname === '/--/auth/callback' ||
        parsed.pathname === '/auth/callback'
      );
    }
    return false;
  } catch {
    return false;
  }
}

const SENSITIVE_ERROR_PATTERN =
  /postgres|sql|relation\s+"|column\s+"|row-level security|permission denied|jwt|secret|service_role|stack/i;

/**
 * Maps raw backend/auth errors to safe, non-leaky messages for the UI while
 * surfacing safe client validation/rate-limit messages from Edge Functions.
 */
export function redactErrorForUser(error: unknown): string {
  if (isDevMode()) {
    console.warn('[StudySync error]', error);
  }

  const rawMessage =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : error &&
            typeof error === 'object' &&
            'message' in error &&
            typeof (error as { message: unknown }).message === 'string'
          ? (error as { message: string }).message
          : null;

  const rawCode =
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string'
      ? (error as { code: string }).code.toLowerCase()
      : '';

  const rawStatus =
    error &&
    typeof error === 'object' &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number'
      ? (error as { status: number }).status
      : null;

  if (!rawMessage) {
    return 'Something went wrong. Please try again.';
  }

  const msg = rawMessage.toLowerCase();

  // Preserve safe, explicitly tagged client-facing validation / cooldown messages
  // before broad substring classifiers can accidentally mask them.
  if (
    error &&
    typeof error === 'object' &&
    'isSafeUserMessage' in error &&
    (error as { isSafeUserMessage: unknown }).isSafeUserMessage === true &&
    !SENSITIVE_ERROR_PATTERN.test(rawMessage)
  ) {
    return sanitizePlainText(rawMessage, 240);
  }

  if (msg.includes('invalid login credentials') || rawCode === 'invalid_credentials') {
    return 'Incorrect email or password.';
  }
  if (msg.includes('email not confirmed') || rawCode === 'email_not_confirmed') {
    return 'Please verify your email address before signing in.';
  }
  if (
    (msg.includes('already') && msg.includes('registered')) ||
    rawCode === 'user_already_exists' ||
    rawCode === 'email_exists'
  ) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (
    msg.includes('provider is not enabled') ||
    msg.includes('unsupported provider') ||
    rawCode === 'oauth_provider_not_supported'
  ) {
    return 'This sign-in option is not enabled yet. Please use Email & Password.';
  }
  if (msg.includes('signups not allowed') || rawCode === 'signup_disabled') {
    return 'New account sign-ups are temporarily disabled.';
  }
  if (
    rawCode === 'email_address_invalid' ||
    msg.includes('unable to validate email address') ||
    (msg.includes('email address') && msg.includes('invalid'))
  ) {
    return 'Please enter a valid, active email address.';
  }
  if (
    rawCode === 'over_email_send_rate_limit' ||
    rawCode === 'over_request_rate_limit' ||
    rawStatus === 429 ||
    msg.includes('for security purposes, you can only request this after') ||
    msg.includes('rate limit') ||
    msg.includes('too many')
  ) {
    const waitMatch = msg.match(/after\s+(\d+)\s+seconds?/);
    if (waitMatch?.[1]) {
      return `Please wait ${waitMatch[1]} seconds before trying again.`;
    }
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (msg.includes('sending confirmation email') || msg.includes('smtp')) {
    return 'Unable to send confirmation email right now. Please try again shortly.';
  }
  if (msg.includes('database error saving new user')) {
    return 'Unable to initialize your profile on signup.';
  }
  if (msg.includes('redirect') && (msg.includes('uri') || msg.includes('url'))) {
    return 'Redirect URL mismatch in app/Supabase Auth settings.';
  }
  if (msg.includes('same password') || msg.includes('different from the old')) {
    return 'Choose a new password that differs from your current password.';
  }
  if (rawCode === 'weak_password' || msg.includes('password')) {
    return 'Password does not meet account requirements (min 8 chars with a letter and number).';
  }
  if (
    msg.includes('network request failed') ||
    msg === 'failed to fetch' ||
    msg.includes('timed out') ||
    msg.includes('network error')
  ) {
    return 'Network connection error. Check your internet and try again.';
  }
  if (msg.includes('row-level security') || msg.includes('permission denied')) {
    return 'You do not have permission to perform this action.';
  }

  return 'Unable to complete request. Please try again.';
}
