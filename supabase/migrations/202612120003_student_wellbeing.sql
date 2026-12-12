-- ============================================================================
-- Migration 0006: Student Wellbeing Logs, AI Screening Reports & Counselors
-- ============================================================================
-- Privacy & Ethical Guarantees:
--   1. `wellbeing_logs` and `wellbeing_reports` enforce strict owner-only RLS
--      (`user_id = (select auth.uid())`) with `anon` and `PUBLIC` revoked.
--   2. Sensitive reflection text is stored AES-256-GCM encrypted at rest in
--      `encrypted_reflection` (ciphertext managed by `wellbeing-log` Edge Fn).
--   3. `counselors` exposes only verified counselor profiles to `authenticated`
--      users; `counselor_bookings` enforces strict owner-only RLS.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Strictly Private `wellbeing_logs` Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wellbeing_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  log_date date NOT NULL DEFAULT (timezone('utc', now()))::date,
  mood_score smallint NOT NULL CHECK (mood_score BETWEEN 1 AND 5),
  sleep_hours numeric(3, 1) NOT NULL CHECK (sleep_hours BETWEEN 0 AND 24),
  stress_level smallint NOT NULL CHECK (stress_level BETWEEN 1 AND 5),
  energy_level smallint NOT NULL CHECK (energy_level BETWEEN 1 AND 5),
  adaptive_question text CHECK (adaptive_question IS NULL OR char_length(adaptive_question) <= 240),
  adaptive_score smallint CHECK (adaptive_score IS NULL OR adaptive_score BETWEEN 1 AND 5),
  encrypted_reflection text,
  late_night_study_streak integer NOT NULL DEFAULT 0 CHECK (late_night_study_streak >= 0),
  skipped_sessions_count integer NOT NULL DEFAULT 0 CHECK (skipped_sessions_count >= 0),
  crisis_keyword_flagged boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT wellbeing_logs_one_per_day UNIQUE (user_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_wellbeing_logs_user_date_cursor
  ON public.wellbeing_logs (user_id, log_date DESC, id DESC)
  INCLUDE (
    mood_score,
    sleep_hours,
    stress_level,
    energy_level,
    late_night_study_streak,
    skipped_sessions_count,
    crisis_keyword_flagged
  );

DROP TRIGGER IF EXISTS trg_wellbeing_logs_updated_at ON public.wellbeing_logs;
CREATE TRIGGER trg_wellbeing_logs_updated_at
  BEFORE UPDATE ON public.wellbeing_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.wellbeing_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.wellbeing_logs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wellbeing_logs TO authenticated;

DROP POLICY IF EXISTS "wellbeing_logs_owner_all" ON public.wellbeing_logs;
CREATE POLICY "wellbeing_logs_owner_all"
  ON public.wellbeing_logs
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 2. Strictly Private `wellbeing_reports` Table (7-14 Day Trend Screening)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wellbeing_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  window_start_date date NOT NULL,
  window_end_date date NOT NULL,
  days_analyzed integer NOT NULL CHECK (days_analyzed >= 7),
  screening_level text NOT NULL
    CHECK (screening_level IN ('low', 'moderate', 'elevated', 'high_distress')),
  phq9_theme_summary text NOT NULL,
  gad7_theme_summary text NOT NULL,
  behavioral_trends text[] NOT NULL DEFAULT '{}'::text[],
  supportive_recommendations text[] NOT NULL DEFAULT '{}'::text[],
  recommend_professional_support boolean NOT NULL DEFAULT false,
  crisis_flagged boolean NOT NULL DEFAULT false,
  disclaimer text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_wellbeing_reports_user_created
  ON public.wellbeing_reports (user_id, created_at DESC);

ALTER TABLE public.wellbeing_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.wellbeing_reports FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.wellbeing_reports TO authenticated;

DROP POLICY IF EXISTS "wellbeing_reports_owner_all" ON public.wellbeing_reports;
CREATE POLICY "wellbeing_reports_owner_all"
  ON public.wellbeing_reports
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 3. Verified Counselors Directory & Private Bookings
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.counselors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 100),
  credentials text NOT NULL CHECK (char_length(btrim(credentials)) BETWEEN 2 AND 120),
  specialties text[] NOT NULL DEFAULT '{}'::text[],
  languages text[] NOT NULL DEFAULT '{}'::text[],
  fee_inr integer NOT NULL DEFAULT 0 CHECK (fee_inr >= 0),
  availability_window text NOT NULL
    CHECK (availability_window IN ('today', 'this_week', 'weekends')),
  next_available_slot text NOT NULL,
  bio text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_counselors_verified_fee
  ON public.counselors (fee_inr ASC, availability_window)
  WHERE verified = true;

ALTER TABLE public.counselors ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.counselors FROM PUBLIC, anon;
GRANT SELECT ON public.counselors TO authenticated;

DROP POLICY IF EXISTS "counselors_select_verified" ON public.counselors;
CREATE POLICY "counselors_select_verified"
  ON public.counselors
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL AND verified = true);

CREATE TABLE IF NOT EXISTS public.counselor_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  counselor_id uuid NOT NULL REFERENCES public.counselors(id) ON DELETE CASCADE,
  preferred_slot text NOT NULL CHECK (char_length(btrim(preferred_slot)) BETWEEN 3 AND 80),
  preferred_language text NOT NULL CHECK (char_length(btrim(preferred_language)) BETWEEN 2 AND 40),
  session_mode text NOT NULL DEFAULT 'video' CHECK (session_mode IN ('video', 'audio')),
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'confirmed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_counselor_bookings_user_created
  ON public.counselor_bookings (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_counselor_bookings_counselor_id
  ON public.counselor_bookings (counselor_id);

ALTER TABLE public.counselor_bookings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.counselor_bookings FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.counselor_bookings TO authenticated;

DROP POLICY IF EXISTS "counselor_bookings_owner_all" ON public.counselor_bookings;
CREATE POLICY "counselor_bookings_owner_all"
  ON public.counselor_bookings
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Seed verified student-focused counselors (idempotent via deterministic UUIDs)
INSERT INTO public.counselors (
  id,
  full_name,
  credentials,
  specialties,
  languages,
  fee_inr,
  availability_window,
  next_available_slot,
  bio,
  verified
)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'Dr. Meera Kulkarni',
    'M.Phil Clinical Psychology (RCI Registered)',
    ARRAY['Academic Burnout', 'Exam Anxiety', 'Sleep Hygiene'],
    ARRAY['English', 'Hindi', 'Marathi'],
    800,
    'today',
    'Today, 6:00 PM IST',
    'Supports university and competitive exam students navigating burnout and perfectionism.',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Arjun Nair',
    'MA Counseling Psychology • Youth Peer Specialist',
    ARRAY['Stress Management', 'Procrastination', 'Career Pressure'],
    ARRAY['English', 'Malayalam', 'Hindi'],
    0,
    'today',
    'Today, 7:30 PM IST',
    'Offers free sliding-scale student counseling focused on sustainable study pacing.',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'Kavita Deshmukh',
    'MSW, Certified CBT Practitioner',
    ARRAY['Low Mood', 'Overwhelm', 'Habit Building'],
    ARRAY['English', 'Hindi', 'Tamil'],
    500,
    'this_week',
    'Tomorrow, 4:00 PM IST',
    'Evidence-informed CBT support for students dealing with prolonged stress and isolation.',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'Dr. Rohan Chatterjee',
    'PhD Counseling Psychology',
    ARRAY['High Distress Support', 'Grief & Transitions', 'Focus Fatigue'],
    ARRAY['English', 'Bengali', 'Hindi'],
    1200,
    'weekends',
    'Saturday, 11:00 AM IST',
    'Works with medical, engineering, and civil service aspirants on emotional resilience.',
    true
  )
ON CONFLICT (id) DO NOTHING;
