-- ============================================================================
-- Migration 0005: Study with AI Sessions, Post-Session Quizzes & Focus Mode
-- ============================================================================
-- Privacy & Security guarantees:
--   1. All tables enforce strict owner-only RLS (`user_id = (select auth.uid())`).
--   2. `study-materials` storage bucket is private (`public = false`) and locked
--      to the owner's `<uid>/` folder for temporary uploaded PDF/text files.
--   3. `study_context` is never readable by other users and can be purged after
--      quiz generation while preserving session history, score, and weak areas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend `study_ai_sessions` for Focus Timer & Material Ingestion
-- ----------------------------------------------------------------------------
ALTER TABLE public.study_ai_sessions
  ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 25
    CHECK (duration_minutes BETWEEN 5 AND 180),
  ADD COLUMN IF NOT EXISTS subject_topic text
    CHECK (subject_topic IS NULL OR char_length(btrim(subject_topic)) BETWEEN 2 AND 160),
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'topic'
    CHECK (source_type IN ('topic', 'notes', 'file')),
  ADD COLUMN IF NOT EXISTS source_file_name text
    CHECK (source_file_name IS NULL OR char_length(source_file_name) <= 255),
  ADD COLUMN IF NOT EXISTS study_context text
    CHECK (study_context IS NULL OR char_length(study_context) <= 40000),
  ADD COLUMN IF NOT EXISTS context_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('setup', 'active', 'quiz_ready', 'completed', 'abandoned')),
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS quiz_score integer
    CHECK (quiz_score IS NULL OR quiz_score BETWEEN 0 AND 10),
  ADD COLUMN IF NOT EXISTS weak_areas text[] NOT NULL DEFAULT '{}'::text[];

CREATE INDEX IF NOT EXISTS idx_study_ai_sessions_user_status_cursor
  ON public.study_ai_sessions (user_id, status, updated_at DESC, id DESC)
  INCLUDE (title, subject_topic, duration_minutes, quiz_score);

-- ----------------------------------------------------------------------------
-- 2. Post-Session AI Quizzes (10 Questions, Owner-Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_ai_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE REFERENCES public.study_ai_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  questions jsonb NOT NULL,
  user_answers jsonb,
  score integer CHECK (score IS NULL OR score BETWEEN 0 AND 10),
  weak_areas text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  submitted_at timestamptz,
  CONSTRAINT study_ai_quizzes_ten_questions CHECK (
    jsonb_typeof(questions) = 'array' AND jsonb_array_length(questions) = 10
  )
);

CREATE INDEX IF NOT EXISTS idx_study_ai_quizzes_user_created
  ON public.study_ai_quizzes (user_id, created_at DESC)
  INCLUDE (session_id, score, weak_areas, submitted_at);

ALTER TABLE public.study_ai_quizzes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.study_ai_quizzes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_ai_quizzes TO authenticated;

DROP POLICY IF EXISTS "study_ai_quizzes_owner_all" ON public.study_ai_quizzes;
CREATE POLICY "study_ai_quizzes_owner_all"
  ON public.study_ai_quizzes
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 3. Focus Mode Whitelist Preferences (Owner-Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.focus_mode_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  whitelisted_apps text[] NOT NULL DEFAULT ARRAY['phone', 'messages', 'calculator', 'emergency']::text[],
  strict_mode_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_focus_mode_preferences_updated_at ON public.focus_mode_preferences;
CREATE TRIGGER trg_focus_mode_preferences_updated_at
  BEFORE UPDATE ON public.focus_mode_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.focus_mode_preferences ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.focus_mode_preferences FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.focus_mode_preferences TO authenticated;

DROP POLICY IF EXISTS "focus_mode_preferences_owner_all" ON public.focus_mode_preferences;
CREATE POLICY "focus_mode_preferences_owner_all"
  ON public.focus_mode_preferences
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 4. Private Storage Bucket for Temporary Study Materials (PDF / TXT)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'study-materials',
  'study-materials',
  false,
  10485760,
  ARRAY['application/pdf', 'text/plain', 'text/markdown']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "study_materials_select_own" ON storage.objects;
CREATE POLICY "study_materials_select_own"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "study_materials_insert_own" ON storage.objects;
CREATE POLICY "study_materials_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "study_materials_delete_own" ON storage.objects;
CREATE POLICY "study_materials_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );
