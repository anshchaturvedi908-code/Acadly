-- ============================================================================
-- Migration 0002: Core Feature Tables (Group Study, Study AI, Wellbeing)
-- ============================================================================
-- Every table enables Row Level Security (RLS), revokes anon access, and uses
-- `(select auth.uid())` scalar subselects for optimal RLS query plans.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Group Study
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 80),
  study_niche public.study_niche NOT NULL,
  is_private boolean NOT NULL DEFAULT false,
  max_participants integer NOT NULL DEFAULT 12 CHECK (max_participants BETWEEN 2 AND 50),
  active_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_study_rooms_niche ON public.study_rooms (study_niche);
CREATE INDEX IF NOT EXISTS idx_study_rooms_host_id ON public.study_rooms (host_id);

DROP TRIGGER IF EXISTS trg_study_rooms_updated_at ON public.study_rooms;
CREATE TRIGGER trg_study_rooms_updated_at
  BEFORE UPDATE ON public.study_rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.study_room_members (
  room_id uuid NOT NULL REFERENCES public.study_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('host', 'member')),
  joined_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_study_room_members_user_id ON public.study_room_members (user_id);

ALTER TABLE public.study_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_room_members ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.study_rooms FROM PUBLIC, anon;
REVOKE ALL ON public.study_room_members FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_room_members TO authenticated;

-- Non-exposed helper checking auth.uid() internally to prevent recursive RLS
-- and block probing other users' room memberships.
CREATE OR REPLACE FUNCTION private.is_room_member(p_room_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (select auth.uid()) IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.study_room_members m
    WHERE m.room_id = p_room_id
      AND m.user_id = (select auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION private.is_room_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_room_member(uuid) TO authenticated;

DROP POLICY IF EXISTS "study_rooms_select_visible" ON public.study_rooms;
CREATE POLICY "study_rooms_select_visible"
  ON public.study_rooms
  FOR SELECT
  TO authenticated
  USING (
    is_private = false
    OR host_id = (select auth.uid())
    OR private.is_room_member(id)
  );

DROP POLICY IF EXISTS "study_rooms_insert_host" ON public.study_rooms;
CREATE POLICY "study_rooms_insert_host"
  ON public.study_rooms
  FOR INSERT
  TO authenticated
  WITH CHECK (host_id = (select auth.uid()));

DROP POLICY IF EXISTS "study_rooms_update_host" ON public.study_rooms;
CREATE POLICY "study_rooms_update_host"
  ON public.study_rooms
  FOR UPDATE
  TO authenticated
  USING (host_id = (select auth.uid()))
  WITH CHECK (host_id = (select auth.uid()));

DROP POLICY IF EXISTS "study_rooms_delete_host" ON public.study_rooms;
CREATE POLICY "study_rooms_delete_host"
  ON public.study_rooms
  FOR DELETE
  TO authenticated
  USING (host_id = (select auth.uid()));

DROP POLICY IF EXISTS "study_room_members_select" ON public.study_room_members;
CREATE POLICY "study_room_members_select"
  ON public.study_room_members
  FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR private.is_room_member(room_id)
  );

DROP POLICY IF EXISTS "study_room_members_insert_self" ON public.study_room_members;
CREATE POLICY "study_room_members_insert_self"
  ON public.study_room_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.study_rooms r
      WHERE r.id = room_id
        AND (r.is_private = false OR r.host_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "study_room_members_delete_self_or_host" ON public.study_room_members;
CREATE POLICY "study_room_members_delete_self_or_host"
  ON public.study_room_members
  FOR DELETE
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.study_rooms r
      WHERE r.id = room_id AND r.host_id = (select auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- 2. Study AI (Strictly Private Owner-Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_ai_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Study Session' CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  study_niche public.study_niche NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_study_ai_sessions_user_id ON public.study_ai_sessions (user_id);

DROP TRIGGER IF EXISTS trg_study_ai_sessions_updated_at ON public.study_ai_sessions;
CREATE TRIGGER trg_study_ai_sessions_updated_at
  BEFORE UPDATE ON public.study_ai_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.study_ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.study_ai_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 16000),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_study_ai_messages_session_id ON public.study_ai_messages (session_id, created_at);

ALTER TABLE public.study_ai_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_ai_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.study_ai_sessions FROM PUBLIC, anon;
REVOKE ALL ON public.study_ai_messages FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_ai_sessions TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.study_ai_messages TO authenticated;

DROP POLICY IF EXISTS "study_ai_sessions_owner_all" ON public.study_ai_sessions;
CREATE POLICY "study_ai_sessions_owner_all"
  ON public.study_ai_sessions
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "study_ai_messages_owner_select" ON public.study_ai_messages;
CREATE POLICY "study_ai_messages_owner_select"
  ON public.study_ai_messages
  FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.study_ai_sessions s
      WHERE s.id = session_id AND s.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "study_ai_messages_owner_insert" ON public.study_ai_messages;
CREATE POLICY "study_ai_messages_owner_insert"
  ON public.study_ai_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.study_ai_sessions s
      WHERE s.id = session_id AND s.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "study_ai_messages_owner_delete" ON public.study_ai_messages;
CREATE POLICY "study_ai_messages_owner_delete"
  ON public.study_ai_messages
  FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 3. Wellbeing (Strictly Private Owner-Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wellbeing_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mood_score smallint NOT NULL CHECK (mood_score BETWEEN 1 AND 5),
  stress_level smallint NOT NULL CHECK (stress_level BETWEEN 1 AND 5),
  focus_minutes integer NOT NULL DEFAULT 0 CHECK (focus_minutes BETWEEN 0 AND 1440),
  reflection_note text CHECK (reflection_note IS NULL OR char_length(reflection_note) <= 1000),
  checked_in_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_wellbeing_checkins_user_date
  ON public.wellbeing_checkins (user_id, checked_in_at DESC);

ALTER TABLE public.wellbeing_checkins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.wellbeing_checkins FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wellbeing_checkins TO authenticated;

DROP POLICY IF EXISTS "wellbeing_checkins_owner_all" ON public.wellbeing_checkins;
CREATE POLICY "wellbeing_checkins_owner_all"
  ON public.wellbeing_checkins
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));
