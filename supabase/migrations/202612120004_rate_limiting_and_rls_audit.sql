-- ============================================================================
-- Migration 0007: Server-Side Rate Limiting & Strict RLS Audit Hardening
-- ============================================================================
-- Fixes identified in security audit:
--   1. Adds `private.api_rate_limits` and `public.check_rate_limit()` (service_role
--      only) for atomic sliding-window rate limiting on Edge Functions.
--   2. Revokes direct client INSERT/UPDATE on `wellbeing_logs`, `wellbeing_reports`,
--      and `study_ai_quizzes` so clients cannot bypass AES-256-GCM encryption,
--      AI screening rules, or server-side quiz grading.
--   3. Enforces ciphertext format check on `wellbeing_logs.encrypted_reflection`.
--   4. Scopes `avatars` storage listing to own folder (`<uid>/`).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Server-Side Sliding-Window Rate Limiter (Non-Exposed Schema)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.api_rate_limits (
  user_id uuid NOT NULL,
  endpoint text NOT NULL,
  window_start timestamptz NOT NULL DEFAULT timezone('utc', now()),
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count >= 1),
  PRIMARY KEY (user_id, endpoint)
);

REVOKE ALL ON private.api_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_user_id uuid,
  p_endpoint text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_cutoff timestamptz := v_now - make_interval(secs => p_window_seconds);
  v_count integer;
  v_window_start timestamptz;
  v_retry_after integer := 0;
BEGIN
  INSERT INTO private.api_rate_limits (user_id, endpoint, window_start, request_count)
  VALUES (p_user_id, p_endpoint, v_now, 1)
  ON CONFLICT (user_id, endpoint) DO UPDATE SET
    window_start = CASE
      WHEN private.api_rate_limits.window_start < v_cutoff THEN v_now
      ELSE private.api_rate_limits.window_start
    END,
    request_count = CASE
      WHEN private.api_rate_limits.window_start < v_cutoff THEN 1
      ELSE private.api_rate_limits.request_count + 1
    END
  RETURNING request_count, window_start
  INTO v_count, v_window_start;

  IF v_count > p_max_requests THEN
    v_retry_after := GREATEST(
      1,
      ceil(EXTRACT(EPOCH FROM (v_window_start + make_interval(secs => p_window_seconds) - v_now)))::integer
    );
    RETURN jsonb_build_object(
      'allowed', false,
      'remaining', 0,
      'retry_after', v_retry_after
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'remaining', GREATEST(0, p_max_requests - v_count),
    'retry_after', 0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(uuid, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(uuid, text, integer, integer)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Prevent Client Tampering on Server-Graded / Encrypted Tables
-- ----------------------------------------------------------------------------
-- Wellbeing logs must only be written via `wellbeing-log` Edge Function (AES-GCM)
REVOKE INSERT, UPDATE ON public.wellbeing_logs FROM authenticated;
DROP POLICY IF EXISTS "wellbeing_logs_owner_all" ON public.wellbeing_logs;
CREATE POLICY "wellbeing_logs_owner_select"
  ON public.wellbeing_logs
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "wellbeing_logs_owner_delete"
  ON public.wellbeing_logs
  FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

ALTER TABLE public.wellbeing_logs
  DROP CONSTRAINT IF EXISTS wellbeing_logs_encrypted_format;
ALTER TABLE public.wellbeing_logs
  ADD CONSTRAINT wellbeing_logs_encrypted_format CHECK (
    encrypted_reflection IS NULL OR encrypted_reflection LIKE 'v1:%'
  );

-- Wellbeing reports must only be created via `wellbeing-report` Edge Function
REVOKE INSERT ON public.wellbeing_reports FROM authenticated;
DROP POLICY IF EXISTS "wellbeing_reports_owner_all" ON public.wellbeing_reports;
CREATE POLICY "wellbeing_reports_owner_select"
  ON public.wellbeing_reports
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "wellbeing_reports_owner_delete"
  ON public.wellbeing_reports
  FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- Quiz rows & scores must only be written/graded via `study-ai-quiz` Edge Function
REVOKE INSERT, UPDATE ON public.study_ai_quizzes FROM authenticated;
DROP POLICY IF EXISTS "study_ai_quizzes_owner_all" ON public.study_ai_quizzes;
CREATE POLICY "study_ai_quizzes_owner_select"
  ON public.study_ai_quizzes
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "study_ai_quizzes_owner_delete"
  ON public.study_ai_quizzes
  FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 3. Tighten `avatars` Storage Object Listing Policy to Own Folder
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "avatars_select_authenticated" ON storage.objects;
CREATE POLICY "avatars_select_own_folder"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );
