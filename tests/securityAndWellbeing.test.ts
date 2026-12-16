import assert from 'node:assert/strict';
import test from 'node:test';

(globalThis as Record<string, unknown>).__DEV__ = false;

import {
  avatarUrlSchema,
  displayNameSchema,
  isHttpsUrl,
  isTrustedRedirectUri,
<<<<<<< HEAD
  isUuid,
=======
  isValidUuid,
>>>>>>> 66acf41 (4th commit)
  passwordSchema,
  profileUpdateSchema,
  redactErrorForUser,
  sanitizePlainText,
  signUpSchema,
} from '../src/shared/security/validators.ts';
import {
  detectClientCrisisKeywords,
  getAdaptiveFollowUpQuestion,
} from '../src/features/wellbeing/utils/wellbeingSafety.ts';

test('sanitizePlainText strips HTML tags and control characters while keeping math operators', () => {
  const dirty = '  Hello <script>alert(1)</script>\u0007\u200B world  ';
  assert.equal(sanitizePlainText(dirty, 100), 'Hello alert(1) world');

  const unclosed = 'Notes <script src=x';
  assert.equal(sanitizePlainText(unclosed, 100), 'Notes');

  const math = 'sleep < 5 and stress > 4';
  assert.equal(sanitizePlainText(math, 100), 'sleep < 5 and stress > 4');
});

<<<<<<< HEAD
test('isHttpsUrl only accepts https scheme URLs with public domains', () => {
=======
test('isHttpsUrl and avatarUrlSchema reject embedded userinfo, oversized URLs, and non-HTTPS schemes', () => {
>>>>>>> 66acf41 (4th commit)
  assert.equal(isHttpsUrl('https://cdn.example.com/avatar.png'), true);
  assert.equal(isHttpsUrl('https://user:pass@cdn.example.com/avatar.png'), false);
  assert.equal(isHttpsUrl('http://cdn.example.com/avatar.png'), false);
  assert.equal(isHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isHttpsUrl('https://127.0.0.1/avatar.png'), false);
  assert.equal(isHttpsUrl('https://169.254.169.254/latest'), false);
  assert.equal(isHttpsUrl('https://localhost/avatar.png'), false);
  assert.equal(isHttpsUrl('https://user:pass@cdn.example.com/a.png'), false);
  assert.equal(isHttpsUrl(null), false);

  assert.equal(
    avatarUrlSchema.safeParse('https://user@cdn.example.com/a.png').success,
    false,
  );
  assert.equal(
    avatarUrlSchema.safeParse(`https://cdn.example.com/${'a'.repeat(500)}`).success,
    false,
  );
});

test('isValidUuid supports UUIDv1-v8 including UUIDv7', () => {
  assert.equal(isValidUuid('11111111-1111-4111-8111-111111111101'), true);
  assert.equal(isValidUuid('0195f1b2-3c4d-7890-8abc-1234567890ab'), true);
  assert.equal(isValidUuid('invalid-uuid'), false);
  assert.equal(isValidUuid(null), false);
});

test('isTrustedRedirectUri only allows expected app scheme auth callback in production', () => {
  assert.equal(
    isTrustedRedirectUri('studysync://auth/callback?code=123', 'studysync'),
    true,
  );
  assert.equal(
    isTrustedRedirectUri('studysync://evil/redirect?code=123', 'studysync'),
    false,
  );
  assert.equal(
    isTrustedRedirectUri('https://evil.example.com/callback', 'studysync'),
    false,
  );
  assert.equal(
    isUuid('11111111-1111-4111-8111-111111111101'),
    true,
  );
  assert.equal(isUuid('not-a-uuid'), false);
});

test('displayNameSchema supports Unicode and apostrophes while rejecting HTML', () => {
  assert.equal(displayNameSchema.safeParse("Aarav O'Connor").success, true);
  assert.equal(displayNameSchema.safeParse('आरव शर्मा').success, true);
  assert.equal(displayNameSchema.safeParse('<script>x</script>').success, false);
});

test('signUpSchema enforces password complexity and valid study niche', () => {
  const valid = signUpSchema.safeParse({
    email: 'Student@Example.com',
    password: 'Password123',
    displayName: 'Aarav',
    studyNiche: 'Engineering',
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.email, 'student@example.com');
  }

  const weakPassword = passwordSchema.safeParse('weak');
  assert.equal(weakPassword.success, false);
});

test('profileUpdateSchema allows omitted avatar_url while still requiring HTTPS when provided', () => {
  const withoutAvatar = profileUpdateSchema.safeParse({
    display_name: 'Riya',
    study_niche: 'Medical',
  });
  assert.equal(withoutAvatar.success, true);

  const nullAvatar = profileUpdateSchema.safeParse({
    display_name: 'Riya',
    study_niche: 'Medical',
    avatar_url: null,
  });
  assert.equal(nullAvatar.success, true);

  const httpAvatar = profileUpdateSchema.safeParse({
    display_name: 'Riya',
    study_niche: 'Medical',
    avatar_url: 'http://insecure.example.com/a.png',
  });
  assert.equal(httpAvatar.success, false);

  const httpsAvatar = profileUpdateSchema.safeParse({
    display_name: 'Riya',
    study_niche: 'Medical',
    avatar_url: 'https://cdn.example.com/a.png',
  });
  assert.equal(httpsAvatar.success, true);
});

test('redactErrorForUser hides raw SQL / RLS details but preserves tagged safe client messages', () => {
  const rlsErr = new Error(
    'new row violates row-level security policy for table "profiles"',
  );
  assert.equal(
    redactErrorForUser(rlsErr),
    'You do not have permission to perform this action.',
  );

  const safeErr = Object.assign(
    new Error('At least 7 days of wellbeing check-ins are required'),
    { isSafeUserMessage: true },
  );
  assert.equal(
    redactErrorForUser(safeErr),
    'At least 7 days of wellbeing check-ins are required',
  );

  // Raw 'Failed to fetch' becomes network error, while UI text mentioning 'fetch' doesn't false-trigger
  assert.equal(
    redactErrorForUser(new Error('Failed to fetch')),
    'Network connection error. Check your internet and try again.',
  );
  const safeFetchText = Object.assign(
    new Error('Unable to fetch study profile right now'),
    { isSafeUserMessage: true },
  );
  assert.equal(
    redactErrorForUser(safeFetchText),
    'Unable to fetch study profile right now',
  );

  // Supabase GoTrue signup cooldown, disabled OAuth provider & duplicate user messages
  assert.equal(
    redactErrorForUser(
      Object.assign(
        new Error('For security purposes, you can only request this after 30 seconds.'),
        { status: 429, code: 'over_email_send_rate_limit' },
      ),
    ),
    'Please wait 30 seconds before trying again.',
  );
  assert.equal(
    redactErrorForUser(
      Object.assign(new Error('Unsupported provider: provider is not enabled'), {
        status: 400,
        code: 'validation_failed',
      }),
    ),
    'This sign-in option is not enabled yet. Please use Email & Password.',
  );
  assert.equal(
    redactErrorForUser(
      new Error('A user with this email address has already been registered'),
    ),
    'An account with this email already exists. Try signing in instead.',
  );
});

test('detectClientCrisisKeywords flags severe distress phrases while avoiding positive phrase false positives', () => {
  assert.equal(detectClientCrisisKeywords('Feeling stressed before exams'), false);
  assert.equal(detectClientCrisisKeywords('I want to live fully this semester'), false);
  assert.equal(detectClientCrisisKeywords('I feel like I want to die'), true);
  assert.equal(detectClientCrisisKeywords("I don't want to live anymore"), true);
  assert.equal(detectClientCrisisKeywords('Thoughts of self-harm lately'), true);
  assert.equal(detectClientCrisisKeywords('I can\u2019t go on anymore'), true);
  assert.equal(detectClientCrisisKeywords('self\nharm thoughts'), true);
  assert.equal(detectClientCrisisKeywords('I <want to die>'), true);
  assert.equal(detectClientCrisisKeywords('just wanna die tonight'), true);
});

test('getAdaptiveFollowUpQuestion adapts to low sleep or high stress', () => {
  const sleepFollowUp = getAdaptiveFollowUpQuestion({
    moodScore: 3,
    sleepHours: 4.5,
    stressLevel: 3,
    energyLevel: 3,
  });
  assert.match(sleepFollowUp.question, /sleep/i);

  const stressFollowUp = getAdaptiveFollowUpQuestion({
    moodScore: 3,
    sleepHours: 7.5,
    stressLevel: 5,
    energyLevel: 3,
  });
  assert.match(stressFollowUp.question, /deadlines/i);
});
