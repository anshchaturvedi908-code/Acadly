-- ============================================================================
-- Migration: Enable Standalone & Threaded Multi-Turn Memory in study_ai_messages
-- ============================================================================
-- Backwards-compatible schema & RLS updates:
--   1. Make `study_ai_messages.session_id` nullable so standalone Tutor chats
--      (without an active or prior `study_ai_sessions` row) persist cleanly.
--   2. Add nullable `thread_id` (uuid) for optional standalone Tutor threads,
--      enforcing mutual exclusivity with `session_id`.
--   3. Update owner-only SELECT and INSERT RLS policies to permit rows where
--      `session_id IS NULL` for `user_id = (select auth.uid())`, while keeping
--      ownership verification against `study_ai_sessions` when `session_id`
--      is non-null.
--   4. Add partial composite cursor indexes for standalone (`session_id IS NULL
--      AND thread_id IS NULL`) and threaded (`session_id IS NULL AND thread_id
--      IS NOT NULL`) memory and history queries.
-- ============================================================================

ALTER TABLE public.study_ai_messages
  ALTER COLUMN session_id DROP NOT NULL;

ALTER TABLE public.study_ai_messages
  ADD COLUMN IF NOT EXISTS thread_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'study_ai_messages_single_scope_check'
      AND conrelid = 'public.study_ai_messages'::regclass
  ) THEN
    ALTER TABLE public.study_ai_messages
      ADD CONSTRAINT study_ai_messages_single_scope_check
      CHECK (NOT (session_id IS NOT NULL AND thread_id IS NOT NULL));
  END IF;
END $$;

DROP POLICY IF EXISTS "study_ai_messages_owner_select" ON public.study_ai_messages;
CREATE POLICY "study_ai_messages_owner_select"
  ON public.study_ai_messages
  FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    AND (
      session_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.study_ai_sessions s
        WHERE s.id = session_id AND s.user_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "study_ai_messages_owner_insert" ON public.study_ai_messages;
CREATE POLICY "study_ai_messages_owner_insert"
  ON public.study_ai_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND (
      session_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.study_ai_sessions s
        WHERE s.id = session_id AND s.user_id = (select auth.uid())
      )
    )
  );

CREATE INDEX IF NOT EXISTS idx_study_ai_messages_standalone_cursor
  ON public.study_ai_messages (user_id, created_at DESC, id DESC)
  WHERE session_id IS NULL AND thread_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_study_ai_messages_thread_cursor
  ON public.study_ai_messages (user_id, thread_id, created_at DESC, id DESC)
  WHERE session_id IS NULL AND thread_id IS NOT NULL;
