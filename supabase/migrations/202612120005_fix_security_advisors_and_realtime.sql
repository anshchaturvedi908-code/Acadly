-- ============================================================================
-- Migration 0008: Resolve Security Advisor Findings & Enable Realtime Queue
-- ============================================================================
-- Fixes:
--   1. Switches `public.public_profiles` and `public.room_kick_votes_public` to
--      `security_invoker = true` (eliminating `security_definer_view` errors)
--      while preserving strict column-level & RLS privacy guarantees.
--   2. Revokes PUBLIC/anon/authenticated EXECUTE on `public.handle_new_user()`
--      (trigger-only function).
--   3. Ensures `public.matchmaking_queue` is included in `supabase_realtime`.
-- ============================================================================

-- 1. Trigger function: revoke direct RPC execution
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 2. `public.public_profiles` with security_invoker = true + zero PII
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_authenticated_public_or_own"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = id
    OR (
      (select auth.uid()) IS NOT NULL
      AND display_name IS NOT NULL
      AND study_niche IS NOT NULL
    )
  );

CREATE OR REPLACE VIEW public.public_profiles
WITH (security_invoker = true, security_barrier = true) AS
SELECT
  p.id,
  p.display_name,
  p.study_niche,
  p.avatar_url
FROM public.profiles AS p
WHERE (select auth.uid()) IS NOT NULL
  AND p.display_name IS NOT NULL
  AND p.study_niche IS NOT NULL;

REVOKE ALL ON public.public_profiles FROM PUBLIC, anon;
GRANT SELECT ON public.public_profiles TO authenticated;

-- 3. `public.room_kick_votes_public` with security_invoker = true
-- Grant column-level SELECT on `kick_votes` ONLY (omitting `initiator_user_id`)
GRANT SELECT (
  id,
  room_id,
  target_user_id,
  status,
  active_member_count,
  yes_count,
  expires_at,
  created_at
) ON public.kick_votes TO authenticated;

DROP POLICY IF EXISTS "kick_votes_select_room_member" ON public.kick_votes;
CREATE POLICY "kick_votes_select_room_member"
  ON public.kick_votes
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND private.is_room_member(room_id)
  );

CREATE OR REPLACE VIEW public.room_kick_votes_public
WITH (security_invoker = true, security_barrier = true) AS
SELECT
  kv.id,
  kv.room_id,
  kv.target_user_id,
  kv.status,
  kv.active_member_count,
  kv.yes_count,
  kv.expires_at,
  kv.created_at
FROM public.kick_votes AS kv
WHERE (select auth.uid()) IS NOT NULL
  AND private.is_room_member(kv.room_id);

REVOKE ALL ON public.room_kick_votes_public FROM PUBLIC, anon;
GRANT SELECT ON public.room_kick_votes_public TO authenticated;

-- 4. Enable Realtime Postgres Changes for `matchmaking_queue` fallback
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'matchmaking_queue'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.matchmaking_queue;
    END IF;
  END IF;
END
$$;
