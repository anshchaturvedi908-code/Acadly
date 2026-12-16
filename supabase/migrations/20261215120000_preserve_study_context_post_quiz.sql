-- ============================================================================
-- Migration: Preserve `study_context` Past Quiz Submission & Extend Expiry
-- ============================================================================
-- Keeps uploaded study notes/document context accessible in `study-ai-chat`
-- during post-sprint quiz review and follow-up Tutor doubts instead of nulling
-- `study_context` immediately when a quiz is submitted:
--   1. Removes `study_context = NULL` from `public.submit_study_quiz_atomic`.
--   2. Extends `context_expires_at` to at least `now + 2 hours` on submission
--      so students have at least 2 hours post-quiz to ask doubts.
--   3. Retains automatic purging of expired rows via `cleanup_expired_state()`.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.submit_study_quiz_atomic(
  p_session_id uuid,
  p_user_id uuid,
  p_quiz_id uuid,
  p_user_answers jsonb,
  p_score integer,
  p_weak_areas text[]
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
BEGIN
  UPDATE public.study_ai_quizzes
  SET user_answers = p_user_answers,
      score = p_score,
      weak_areas = COALESCE(p_weak_areas, '{}'::text[]),
      submitted_at = v_now
  WHERE id = p_quiz_id
    AND session_id = p_session_id
    AND user_id = p_user_id
    AND submitted_at IS NULL;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.study_ai_sessions
  SET status = 'completed',
      quiz_score = p_score,
      weak_areas = COALESCE(p_weak_areas, '{}'::text[]),
      completed_at = v_now,
      context_expires_at = GREATEST(
        COALESCE(context_expires_at, v_now),
        v_now + interval '2 hours'
      ),
      updated_at = v_now
  WHERE id = p_session_id
    AND user_id = p_user_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_study_quiz_atomic(uuid, uuid, uuid, jsonb, integer, text[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_study_quiz_atomic(uuid, uuid, uuid, jsonb, integer, text[])
  TO service_role;
