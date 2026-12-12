-- ============================================================================
-- Migration 0003: Postgres Query & Index Optimizations (Supabase Best Practices)
-- ============================================================================
-- Applies:
--   1. Foreign-key index coverage (`study_ai_messages.user_id`) to eliminate
--      sequential scans on ON DELETE CASCADE and RLS owner checks.
--   2. Partial covering indexes (`INCLUDE`) for Index-Only Scans on
--      `public_profiles` and active public `study_rooms`.
--   3. Composite keyset-pagination indexes (`(col, id)`) for O(1) cursor
--      pagination without OFFSET scans on `study_ai_sessions`,
--      `study_ai_messages`, `study_rooms`, and `wellbeing_checkins`.
--   4. Direct predicate-pushdown `public.public_profiles` view with
--      `security_barrier = true` and defense-in-depth auth check (removing
--      the PL/pgSQL set-returning function optimization fence).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Remove set-returning optimization fence on `public_profiles`
-- ----------------------------------------------------------------------------
-- Note: `public.profiles` enforces owner-only RLS (`(select auth.uid()) = id`).
-- `public.public_profiles` intentionally runs as view owner with
-- `security_barrier = true`, revokes `anon`/`PUBLIC` privileges, checks
-- `(select auth.uid()) IS NOT NULL`, and exposes ONLY non-PII columns so
-- PostgreSQL can push WHERE, ORDER BY, and LIMIT predicates directly into the
-- partial covering indexes below.
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true) AS
SELECT
  p.id,
  p.display_name,
  p.study_niche,
  p.avatar_url
FROM public.profiles AS p
WHERE (select auth.uid()) IS NOT NULL
  AND p.display_name IS NOT NULL
  AND p.study_niche IS NOT NULL;

REVOKE ALL ON public.public_profiles FROM PUBLIC;
REVOKE ALL ON public.public_profiles FROM anon;
GRANT SELECT ON public.public_profiles TO authenticated;

DROP FUNCTION IF EXISTS private.fetch_public_profiles();

-- ----------------------------------------------------------------------------
-- 2. Partial Covering Indexes for `public.profiles` / `public_profiles`
-- ----------------------------------------------------------------------------
-- Enables Index-Only Scans for niche directory listing + keyset cursor (`id`)
CREATE INDEX IF NOT EXISTS idx_profiles_public_niche_covering
  ON public.profiles (study_niche, id ASC)
  INCLUDE (display_name, avatar_url)
  WHERE display_name IS NOT NULL AND study_niche IS NOT NULL;

-- Enables Index-Only Scans for batched `.in('id', ...)` and single-peer lookups
CREATE INDEX IF NOT EXISTS idx_profiles_public_id_covering
  ON public.profiles (id ASC)
  INCLUDE (display_name, study_niche, avatar_url)
  WHERE display_name IS NOT NULL AND study_niche IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. Group Study Indexes (Partial + Composite + Covering)
-- ----------------------------------------------------------------------------
-- Replace single-column niche index with partial composite covering index
-- matching public room discovery (`WHERE is_private = false` + keyset order)
DROP INDEX IF EXISTS public.idx_study_rooms_niche;

CREATE INDEX IF NOT EXISTS idx_study_rooms_public_niche_cursor
  ON public.study_rooms (study_niche, created_at DESC, id DESC)
  INCLUDE (host_id, title, max_participants, active_until)
  WHERE is_private = false;

-- Supports listing all public rooms across niches with O(1) cursor pagination
CREATE INDEX IF NOT EXISTS idx_study_rooms_public_recent_cursor
  ON public.study_rooms (created_at DESC, id DESC)
  INCLUDE (host_id, title, study_niche, max_participants, active_until)
  WHERE is_private = false;

-- ----------------------------------------------------------------------------
-- 4. Study AI Indexes (Missing FK Index + Keyset Cursor Covering Index)
-- ----------------------------------------------------------------------------
-- Upgrade sessions index to support owner-filtered cursor pagination
DROP INDEX IF EXISTS public.idx_study_ai_sessions_user_id;

CREATE INDEX IF NOT EXISTS idx_study_ai_sessions_user_cursor
  ON public.study_ai_sessions (user_id, updated_at DESC, id DESC)
  INCLUDE (title, study_niche);

-- Critical FK index on `study_ai_messages.user_id` for ON DELETE CASCADE and RLS
CREATE INDEX IF NOT EXISTS idx_study_ai_messages_user_id
  ON public.study_ai_messages (user_id);

-- Upgrade message timeline index for deterministic cursor pagination
DROP INDEX IF EXISTS public.idx_study_ai_messages_session_id;

CREATE INDEX IF NOT EXISTS idx_study_ai_messages_session_cursor
  ON public.study_ai_messages (session_id, created_at ASC, id ASC);

-- ----------------------------------------------------------------------------
-- 5. Wellbeing Indexes (Keyset Cursor + Covering Index)
-- ----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_wellbeing_checkins_user_date;

CREATE INDEX IF NOT EXISTS idx_wellbeing_checkins_user_cursor
  ON public.wellbeing_checkins (user_id, checked_in_at DESC, id DESC)
  INCLUDE (mood_score, stress_level, focus_minutes);
