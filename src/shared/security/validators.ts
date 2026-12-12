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
    /^[a-zA-Z0-9\s._-]+$/,
    'Display name can only use letters, numbers, spaces, dots, underscores, or hyphens',
  );

export const studyNicheSchema = z.enum(STUDY_NICHES, {
  errorMap: () => ({ message: 'Select a valid study niche' }),
});

export const avatarUrlSchema = z
  .string()
  .trim()
  .url('Avatar URL must be a valid URL')
  .refine((url) => url.startsWith('https://'), 'Avatar URL must use HTTPS')
  .nullable()
  .optional();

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
const HTML_TAG_REGEX = /<[^>]*>/g;

/**
 * Strips control characters and HTML tags from user-supplied text before
 * displaying or sending to chat/AI/wellbeing endpoints.
 */
export function sanitizePlainText(input: string, maxLength = 4000): string {
  return input
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(HTML_TAG_REGEX, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates OAuth redirect URIs against trusted application schemes.
 */
export function isTrustedRedirectUri(uri: string, expectedScheme: string): boolean {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol === `${expectedScheme}:`) {
      return true;
    }
    if (
      __DEV__ &&
      (parsed.protocol === 'exp:' ||
        parsed.protocol === `exp+${expectedScheme}:`)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Maps raw backend/auth errors to safe, non-leaky messages for the UI.
 */
export function redactErrorForUser(error: unknown): string {
  if (__DEV__) {
    console.warn('[StudySync error]', error);
  }

  const rawMessage =
    error instanceof Error
      ? error.message
      : error &&
          typeof error === 'object' &&
          'message' in error &&
          typeof (error as { message: unknown }).message === 'string'
        ? (error as { message: string }).message
        : null;

  if (!rawMessage) {
    return 'Something went wrong. Please try again.';
  }

  const msg = rawMessage.toLowerCase();

  if (msg.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please verify your email address before signing in.';
  }
  if (msg.includes('user already registered')) {
    return 'An account with this email already exists.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (msg.includes('sending confirmation email') || msg.includes('smtp')) {
    return 'Unable to send confirmation email. Check Supabase Email/SMTP settings.';
  }
  if (msg.includes('database error saving new user')) {
    return 'Unable to initialize your profile on signup.';
  }
  if (msg.includes('redirect') && msg.includes('uri')) {
    return 'Redirect URL mismatch in app/Supabase Auth settings.';
  }
  if (msg.includes('password')) {
    return 'Password does not meet account requirements.';
  }
  if (msg.includes('network') || msg.includes('fetch')) {
    return 'Network connection error. Check your internet and try again.';
  }
  if (msg.includes('row-level security') || msg.includes('permission denied')) {
    return 'You do not have permission to perform this action.';
  }

  return 'Unable to complete request. Please try again.';
}
