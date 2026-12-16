-- ============================================================================
-- Migration 0010: Comprehensive Security, Concurrency, RLS & Cleanup Fixes
-- ============================================================================
-- Addresses all verified database, RLS, lock, constraint, and cleanup defects:
--   1. Restores strict owner-only SELECT RLS on `public.profiles` backed by a
--      trigger-synced, non-PII `public.public_profile_cards` table +
--      `security_invoker = true` `public.public_profiles` view.
--   2. Locks `public.counselor_bookings` UPDATE privileges to `status` only with
--      a BEFORE UPDATE immutability guard trigger + date-scoped unique slot
--      index + `is_demo` flag on synthetic counselor seed rows.
--   3. Revokes direct client writes on `public.study_rooms` and
--      `public.study_ai_sessions`, restricts raw `study_context` SELECT access,
--      and exposes safe owner-verified transition RPCs.
--   4. Aligns matchmaking & open-room advisory lock namespaces (`matchmake:...`),
--      adds `FOR UPDATE` row locking + `BEFORE INSERT` capacity trigger on
--      `study_room_members`, sets 2-hour `active_until` TTLs on matched rooms,
--      and adds 2-minute queue liveness heartbeats.
--   5. Restricts `room_bans` visibility to the banned user only, removes raw
--      PostgREST SELECT privileges on `kick_votes` in favor of a validated
--      `get_room_open_vote()` RPC, and adds atomic transactional RPCs for kick
--      votes and post-session quiz submissions.
--   6. Adds strict `days_analyzed` & quiz JSON constraints, enables Realtime CDC
--      for `study_room_members` and `study_rooms`, and adds `cleanup_expired_state()`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Restore Strict Owner-Only `public.profiles` + Synced Public Directory
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.public_profile_cards (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  study_niche public.study_niche NOT NULL,
  avatar_url text
);

CREATE INDEX IF NOT EXISTS idx_public_profile_cards_niche_cursor
  ON public.public_profile_cards (study_niche, id ASC)
  INCLUDE (display_name, avatar_url);

CREATE INDEX IF NOT EXISTS idx_public_profile_cards_id_covering
  ON public.public_profile_cards (id ASC)
  INCLUDE (display_name, study_niche, avatar_url);

ALTER TABLE public.public_profile_cards ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.public_profile_cards FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profile_cards TO authenticated;

DROP POLICY IF EXISTS "public_profile_cards_select_authenticated" ON public.public_profile_cards;
CREATE POLICY "public_profile_cards_select_authenticated"
  ON public.public_profile_cards
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

CREATE OR REPLACE FUNCTION private.sync_public_profile_cards()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.public_profile_cards WHERE id = OLD.id;
    RETURN OLD;
  END IF;

  IF NEW.display_name IS NOT NULL AND NEW.study_niche IS NOT NULL THEN
    INSERT INTO public.public_profile_cards (id, display_name, study_niche, avatar_url)
    VALUES (NEW.id, NEW.display_name, NEW.study_niche, NEW.avatar_url)
    ON CONFLICT (id) DO UPDATE SET
      display_name = EXCLUDED.display_name,
      study_niche = EXCLUDED.study_niche,
      avatar_url = EXCLUDED.avatar_url;
  ELSE
    DELETE FROM public.public_profile_cards WHERE id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_public_profile_cards() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profiles_sync_public_cards ON public.profiles;
CREATE TRIGGER trg_profiles_sync_public_cards
  AFTER INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_public_profile_cards();

-- Backfill existing completed profiles into `public_profile_cards`
INSERT INTO public.public_profile_cards (id, display_name, study_niche, avatar_url)
SELECT p.id, p.display_name, p.study_niche, p.avatar_url
FROM public.profiles AS p
WHERE p.display_name IS NOT NULL
  AND p.study_niche IS NOT NULL
ON CONFLICT (id) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  study_niche = EXCLUDED.study_niche,
  avatar_url = EXCLUDED.avatar_url;

DELETE FROM public.public_profile_cards AS c
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles AS p
  WHERE p.id = c.id
    AND p.display_name IS NOT NULL
    AND p.study_niche IS NOT NULL
);

-- Recreate `public.public_profiles` view with `security_invoker = true` over the
-- non-PII mirror table (zero timestamps, zero emails, strict auth check)
CREATE OR REPLACE VIEW public.public_profiles
WITH (security_invoker = true, security_barrier = true) AS
SELECT
  c.id,
  c.display_name,
  c.study_niche,
  c.avatar_url
FROM public.public_profile_cards AS c
WHERE (select auth.uid()) IS NOT NULL;

REVOKE ALL ON public.public_profiles FROM PUBLIC, anon;
GRANT SELECT ON public.public_profiles TO authenticated;

-- Restore strict owner-only RLS on `public.profiles`
DROP POLICY IF EXISTS "profiles_select_authenticated_public_or_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

-- ----------------------------------------------------------------------------
-- 2. Harden `counselors` & `counselor_bookings` Immutability / Slot Scoping
-- ----------------------------------------------------------------------------
ALTER TABLE public.counselors
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;

UPDATE public.counselors
SET is_demo = true
WHERE id IN (
  '11111111-1111-4111-8111-111111111101',
  '11111111-1111-4111-8111-111111111102',
  '11111111-1111-4111-8111-111111111103',
  '11111111-1111-4111-8111-111111111104'
);

ALTER TABLE public.counselor_bookings
  ADD COLUMN IF NOT EXISTS requested_date date NOT NULL DEFAULT (timezone('utc', now()))::date,
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;

DROP INDEX IF EXISTS public.idx_counselor_bookings_active_unique;
CREATE UNIQUE INDEX IF NOT EXISTS idx_counselor_bookings_active_unique
  ON public.counselor_bookings (user_id, counselor_id, requested_date)
  WHERE status IN ('requested', 'confirmed');

-- Prevent authenticated callers from mutating anything except `status: requested -> cancelled`
REVOKE UPDATE ON public.counselor_bookings FROM authenticated;
GRANT UPDATE (status) ON public.counselor_bookings TO authenticated;

CREATE OR REPLACE FUNCTION private.guard_counselor_booking_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF OLD.status <> 'requested' OR NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Authenticated callers can only cancel requested bookings'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.counselor_id IS DISTINCT FROM OLD.counselor_id
      OR NEW.preferred_slot IS DISTINCT FROM OLD.preferred_slot
      OR NEW.preferred_language IS DISTINCT FROM OLD.preferred_language
      OR NEW.session_mode IS DISTINCT FROM OLD.session_mode
      OR NEW.requested_date IS DISTINCT FROM OLD.requested_date
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at
    THEN
      RAISE EXCEPTION 'Only booking cancellation status may be updated'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.status = 'confirmed' AND OLD.status <> 'confirmed' AND NEW.confirmed_at IS NULL THEN
    NEW.confirmed_at = timezone('utc', now());
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_counselor_booking_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_counselor_bookings_guard_update ON public.counselor_bookings;
CREATE TRIGGER trg_counselor_bookings_guard_update
  BEFORE UPDATE ON public.counselor_bookings
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_counselor_booking_update();

-- ----------------------------------------------------------------------------
-- 3. Lock Down Direct Client Writes on `study_rooms` & `study_ai_sessions`
-- ----------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE ON public.study_rooms FROM authenticated;
DROP POLICY IF EXISTS "study_rooms_insert_host" ON public.study_rooms;
DROP POLICY IF EXISTS "study_rooms_update_host" ON public.study_rooms;
DROP POLICY IF EXISTS "study_rooms_delete_host" ON public.study_rooms;

REVOKE SELECT, INSERT, UPDATE ON public.study_ai_sessions FROM authenticated;
GRANT SELECT (
  id,
  user_id,
  title,
  study_niche,
  duration_minutes,
  subject_topic,
  source_type,
  source_file_name,
  context_expires_at,
  status,
  started_at,
  ends_at,
  completed_at,
  quiz_score,
  weak_areas,
  created_at,
  updated_at
) ON public.study_ai_sessions TO authenticated;

DROP POLICY IF EXISTS "study_ai_sessions_owner_all" ON public.study_ai_sessions;
DROP POLICY IF EXISTS "study_ai_sessions_owner_select" ON public.study_ai_sessions;
CREATE POLICY "study_ai_sessions_owner_select"
  ON public.study_ai_sessions
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "study_ai_sessions_owner_delete" ON public.study_ai_sessions;
CREATE POLICY "study_ai_sessions_owner_delete"
  ON public.study_ai_sessions
  FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- Safe RPC for abandoning an active focus session cleanly without direct table UPDATE
CREATE OR REPLACE FUNCTION public.abandon_study_session(p_session_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (select auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.study_ai_sessions
  SET status = 'abandoned',
      study_context = NULL,
      updated_at = timezone('utc', now())
  WHERE id = p_session_id
    AND user_id = v_uid
    AND status IN ('setup', 'active');
END;
$$;

REVOKE ALL ON FUNCTION public.abandon_study_session(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.abandon_study_session(uuid) TO authenticated;

-- Safe RPC transitioning active session -> quiz_ready when timer ends or user finishes early
CREATE OR REPLACE FUNCTION public.finish_study_session_timer(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (select auth.uid());
  v_row public.study_ai_sessions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.study_ai_sessions
  SET status = CASE WHEN status = 'active' THEN 'quiz_ready' ELSE status END,
      updated_at = timezone('utc', now())
  WHERE id = p_session_id
    AND user_id = v_uid
    AND status IN ('active', 'quiz_ready', 'completed')
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Study session not found or abandoned' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'status', v_row.status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.finish_study_session_timer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finish_study_session_timer(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Room Member Cap Trigger, Heartbeat Queue, & Aligned Matchmaking Locks
-- ----------------------------------------------------------------------------
ALTER TABLE public.matchmaking_queue
  ADD COLUMN IF NOT EXISTS last_heartbeat_at timestamptz NOT NULL DEFAULT timezone('utc', now());

CREATE INDEX IF NOT EXISTS idx_matchmaking_queue_niche_waiting_hb
  ON public.matchmaking_queue (study_niche, last_heartbeat_at DESC, enqueued_at ASC, user_id)
  WHERE status = 'waiting';

CREATE OR REPLACE FUNCTION private.enforce_study_room_member_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_room record;
  v_user_niche public.study_niche;
  v_current_count integer;
  v_now timestamptz := timezone('utc', now());
BEGIN
  SELECT r.id, r.study_niche, r.is_private, r.status, r.max_participants, r.active_until
  INTO v_room
  FROM public.study_rooms r
  WHERE r.id = NEW.room_id
  FOR UPDATE;

  IF NOT FOUND OR v_room.status <> 'active' OR (v_room.active_until IS NOT NULL AND v_room.active_until <= v_now) THEN
    RAISE EXCEPTION 'Study room is no longer active' USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.room_bans b
    WHERE b.room_id = NEW.room_id AND b.banned_user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'You have been removed from this study room session' USING ERRCODE = '42501';
  END IF;

  IF NOT v_room.is_private THEN
    SELECT p.study_niche INTO v_user_niche
    FROM public.profiles p
    WHERE p.id = NEW.user_id AND p.display_name IS NOT NULL;

    IF v_user_niche IS DISTINCT FROM v_room.study_niche THEN
      RAISE EXCEPTION 'Study room niche does not match your profile niche' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT count(*) INTO v_current_count
  FROM public.study_room_members m
  WHERE m.room_id = NEW.room_id;

  IF v_current_count >= v_room.max_participants THEN
    RAISE EXCEPTION 'This study room is full' USING ERRCODE = '54000';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_study_room_member_cap() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_study_room_members_enforce_cap ON public.study_room_members;
CREATE TRIGGER trg_study_room_members_enforce_cap
  BEFORE INSERT ON public.study_room_members
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_study_room_member_cap();

-- Queue heartbeat RPC so disconnected waiting clients expire cleanly after 2 minutes
CREATE OR REPLACE FUNCTION public.heartbeat_matchmaking_queue(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_row public.matchmaking_queue%ROWTYPE;
  v_waiting_count integer := 0;
BEGIN
  UPDATE public.matchmaking_queue
  SET last_heartbeat_at = v_now,
      updated_at = v_now
  WHERE user_id = p_user_id
    AND status = 'waiting'
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    SELECT * INTO v_row
    FROM public.matchmaking_queue
    WHERE user_id = p_user_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'idle', 'matched_room_id', NULL, 'waiting_count', 0);
    END IF;

    RETURN jsonb_build_object(
      'status', v_row.status,
      'study_niche', v_row.study_niche,
      'matched_room_id', v_row.matched_room_id,
      'waiting_count', 0
    );
  END IF;

  SELECT count(*) INTO v_waiting_count
  FROM public.matchmaking_queue mq
  WHERE mq.study_niche = v_row.study_niche
    AND mq.status = 'waiting'
    AND mq.last_heartbeat_at >= v_now - interval '2 minutes';

  RETURN jsonb_build_object(
    'status', 'waiting',
    'study_niche', v_row.study_niche,
    'matched_room_id', NULL,
    'waiting_count', v_waiting_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.heartbeat_matchmaking_queue(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.heartbeat_matchmaking_queue(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.matchmake_niche_room(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_niche public.study_niche;
  v_now timestamptz := timezone('utc', now());
  v_existing_room_id uuid;
  v_open_room_id uuid;
  v_waiting_ids uuid[];
  v_waiting_count integer;
  v_new_room_id uuid;
  v_member_count integer;
BEGIN
  SELECT p.study_niche
  INTO v_niche
  FROM public.profiles p
  WHERE p.id = p_user_id
    AND p.display_name IS NOT NULL;

  IF v_niche IS NULL THEN
    RAISE EXCEPTION 'Complete your profile and study niche before matchmaking'
      USING ERRCODE = '22023';
  END IF;

  -- Unified niche advisory lock shared with join_open_study_room
  PERFORM pg_advisory_xact_lock(hashtext('matchmake:' || v_niche::text));

  -- Close expired rooms or empty zombie rooms in this niche
  UPDATE public.study_rooms r
  SET status = 'ended',
      updated_at = v_now
  WHERE r.study_niche = v_niche
    AND r.status = 'active'
    AND (
      (r.active_until IS NOT NULL AND r.active_until <= v_now)
      OR NOT EXISTS (
        SELECT 1 FROM public.study_room_members m WHERE m.room_id = r.id
      )
    );

  -- 1. If already in an active non-expired study room, return it idempotently
  SELECT m.room_id
  INTO v_existing_room_id
  FROM public.study_room_members m
  JOIN public.study_rooms r ON r.id = m.room_id
  WHERE m.user_id = p_user_id
    AND r.status = 'active'
    AND (r.active_until IS NULL OR r.active_until > v_now)
    AND NOT EXISTS (
      SELECT 1 FROM public.room_bans b
      WHERE b.room_id = r.id AND b.banned_user_id = p_user_id
    )
  ORDER BY m.joined_at DESC
  LIMIT 1;

  IF v_existing_room_id IS NOT NULL THEN
    SELECT count(*) INTO v_member_count
    FROM public.study_room_members m
    WHERE m.room_id = v_existing_room_id;

    RETURN jsonb_build_object(
      'status', 'matched',
      'room_id', v_existing_room_id,
      'study_niche', v_niche,
      'member_count', v_member_count,
      'matched_user_ids', jsonb_build_array(p_user_id)
    );
  END IF;

  -- 2. Join an active public room in the exact same niche with < 6 members
  SELECT r.id
  INTO v_open_room_id
  FROM public.study_rooms r
  WHERE r.status = 'active'
    AND r.is_private = false
    AND r.study_niche = v_niche
    AND (r.active_until IS NULL OR r.active_until > v_now)
    AND NOT EXISTS (
      SELECT 1 FROM public.room_bans b
      WHERE b.room_id = r.id AND b.banned_user_id = p_user_id
    )
    AND (
      SELECT count(*) FROM public.study_room_members m
      WHERE m.room_id = r.id
    ) < r.max_participants
  ORDER BY r.created_at ASC, r.id ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF v_open_room_id IS NOT NULL THEN
    INSERT INTO public.study_room_members (room_id, user_id, role)
    VALUES (v_open_room_id, p_user_id, 'member')
    ON CONFLICT (room_id, user_id) DO NOTHING;

    INSERT INTO public.matchmaking_queue (user_id, study_niche, status, matched_room_id, last_heartbeat_at)
    VALUES (p_user_id, v_niche, 'matched', v_open_room_id, v_now)
    ON CONFLICT (user_id) DO UPDATE SET
      study_niche = EXCLUDED.study_niche,
      status = 'matched',
      matched_room_id = EXCLUDED.matched_room_id,
      last_heartbeat_at = v_now,
      updated_at = v_now;

    SELECT count(*) INTO v_member_count
    FROM public.study_room_members m
    WHERE m.room_id = v_open_room_id;

    RETURN jsonb_build_object(
      'status', 'matched',
      'room_id', v_open_room_id,
      'study_niche', v_niche,
      'member_count', v_member_count,
      'matched_user_ids', jsonb_build_array(p_user_id)
    );
  END IF;

  -- 3. Expire stale queue entries (> 2 minutes without heartbeat)
  UPDATE public.matchmaking_queue
  SET status = 'cancelled',
      updated_at = v_now
  WHERE status = 'waiting'
    AND last_heartbeat_at < v_now - interval '2 minutes';

  -- Enqueue current user cleanly with fresh heartbeat
  INSERT INTO public.matchmaking_queue (
    user_id, study_niche, status, matched_room_id, enqueued_at, last_heartbeat_at
  )
  VALUES (p_user_id, v_niche, 'waiting', NULL, v_now, v_now)
  ON CONFLICT (user_id) DO UPDATE SET
    study_niche = EXCLUDED.study_niche,
    status = 'waiting',
    matched_room_id = NULL,
    enqueued_at = CASE
      WHEN public.matchmaking_queue.status = 'waiting'
        AND public.matchmaking_queue.study_niche = EXCLUDED.study_niche
      THEN public.matchmaking_queue.enqueued_at
      ELSE v_now
    END,
    last_heartbeat_at = v_now,
    updated_at = v_now;

  -- Collect up to 6 active waiting users whose profile matches v_niche
  SELECT array_agg(q.user_id ORDER BY q.enqueued_at ASC)
  INTO v_waiting_ids
  FROM (
    SELECT mq.user_id, mq.enqueued_at
    FROM public.matchmaking_queue mq
    JOIN public.profiles pr ON pr.id = mq.user_id
    WHERE mq.study_niche = v_niche
      AND pr.study_niche = v_niche
      AND mq.status = 'waiting'
      AND mq.last_heartbeat_at >= v_now - interval '2 minutes'
    ORDER BY mq.enqueued_at ASC
    LIMIT 6
  ) AS q;

  v_waiting_count := COALESCE(array_length(v_waiting_ids, 1), 0);

  IF v_waiting_count >= 5 THEN
    v_new_room_id := gen_random_uuid();

    INSERT INTO public.study_rooms (
      id,
      host_id,
      title,
      study_niche,
      is_private,
      max_participants,
      status,
      livekit_room_name,
      active_until
    )
    VALUES (
      v_new_room_id,
      v_waiting_ids[1],
      v_niche::text || ' Study Room',
      v_niche,
      false,
      6,
      'active',
      'studysync-' || replace(v_new_room_id::text, '-', ''),
      v_now + interval '2 hours'
    );

    INSERT INTO public.study_room_members (room_id, user_id, role)
    SELECT
      v_new_room_id,
      u_id,
      CASE WHEN idx = 1 THEN 'host' ELSE 'member' END
    FROM unnest(v_waiting_ids) WITH ORDINALITY AS t(u_id, idx)
    ON CONFLICT (room_id, user_id) DO NOTHING;

    UPDATE public.matchmaking_queue
    SET status = 'matched',
        matched_room_id = v_new_room_id,
        updated_at = v_now
    WHERE user_id = ANY (v_waiting_ids);

    RETURN jsonb_build_object(
      'status', 'matched',
      'room_id', v_new_room_id,
      'study_niche', v_niche,
      'member_count', v_waiting_count,
      'matched_user_ids', to_jsonb(v_waiting_ids)
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'waiting',
    'room_id', NULL,
    'study_niche', v_niche,
    'waiting_count', v_waiting_count,
    'needed_count', 5
  );
END;
$$;

REVOKE ALL ON FUNCTION public.matchmake_niche_room(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.matchmake_niche_room(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.join_open_study_room(p_user_id uuid, p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_niche public.study_niche;
  v_room record;
  v_now timestamptz := timezone('utc', now());
  v_count integer;
  v_already_member boolean;
BEGIN
  SELECT p.study_niche
  INTO v_user_niche
  FROM public.profiles p
  WHERE p.id = p_user_id
    AND p.display_name IS NOT NULL;

  IF v_user_niche IS NULL THEN
    RAISE EXCEPTION 'Complete your profile before joining a study room'
      USING ERRCODE = '22023';
  END IF;

  -- Synchronize on the exact same niche lock namespace as `matchmake_niche_room`
  PERFORM pg_advisory_xact_lock(hashtext('matchmake:' || v_user_niche::text));

  SELECT r.id, r.study_niche, r.is_private, r.status, r.max_participants, r.active_until
  INTO v_room
  FROM public.study_rooms r
  WHERE r.id = p_room_id
  FOR UPDATE;

  IF NOT FOUND OR v_room.status <> 'active' OR (v_room.active_until IS NOT NULL AND v_room.active_until <= v_now) THEN
    RAISE EXCEPTION 'Study room is no longer active'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_room.is_private THEN
    RAISE EXCEPTION 'Cannot directly join a private room'
      USING ERRCODE = '42501';
  END IF;

  IF v_room.study_niche <> v_user_niche THEN
    RAISE EXCEPTION 'Study room niche does not match your profile niche'
      USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.room_bans b
    WHERE b.room_id = p_room_id AND b.banned_user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'You have been removed from this study room session'
      USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.study_room_members m
    WHERE m.room_id = p_room_id AND m.user_id = p_user_id
  ) INTO v_already_member;

  IF NOT v_already_member THEN
    SELECT count(*) INTO v_count
    FROM public.study_room_members m
    WHERE m.room_id = p_room_id;

    IF v_count >= v_room.max_participants THEN
      RAISE EXCEPTION 'This study room is full'
        USING ERRCODE = '54000';
    END IF;

    INSERT INTO public.study_room_members (room_id, user_id, role)
    VALUES (p_room_id, p_user_id, 'member')
    ON CONFLICT (room_id, user_id) DO NOTHING;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.study_room_members m
  WHERE m.room_id = p_room_id;

  INSERT INTO public.matchmaking_queue (user_id, study_niche, status, matched_room_id, last_heartbeat_at)
  VALUES (p_user_id, v_user_niche, 'matched', p_room_id, v_now)
  ON CONFLICT (user_id) DO UPDATE SET
    study_niche = EXCLUDED.study_niche,
    status = 'matched',
    matched_room_id = EXCLUDED.matched_room_id,
    last_heartbeat_at = v_now,
    updated_at = v_now;

  RETURN jsonb_build_object(
    'status', 'matched',
    'room_id', p_room_id,
    'study_niche', v_room.study_niche,
    'member_count', v_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.join_open_study_room(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_open_study_room(uuid, uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 5. Restrict `room_bans`, Harden `kick_votes` Access & Atomic Vote/Quiz RPCs
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "room_bans_select_relevant" ON public.room_bans;
CREATE POLICY "room_bans_select_relevant"
  ON public.room_bans
  FOR SELECT
  TO authenticated
  USING (banned_user_id = (select auth.uid()));

-- Remove raw direct PostgREST table SELECT on `kick_votes` and expose only
-- active sanitized open votes through a membership-checked RPC.
DROP VIEW IF EXISTS public.room_kick_votes_public;
DROP POLICY IF EXISTS "kick_votes_select_room_member" ON public.kick_votes;
REVOKE ALL ON public.kick_votes FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_room_open_vote(p_room_id uuid)
RETURNS TABLE (
  id uuid,
  room_id uuid,
  target_user_id uuid,
  status text,
  active_member_count integer,
  yes_count integer,
  expires_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (select auth.uid()) IS NULL OR NOT private.is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'Not an active member of this study room' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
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
  WHERE kv.room_id = p_room_id
    AND kv.status = 'open'
    AND kv.expires_at > timezone('utc', now())
  ORDER BY kv.created_at DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_room_open_vote(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_room_open_vote(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.initiate_kick_vote_atomic(
  p_room_id uuid,
  p_target_user_id uuid,
  p_initiator_user_id uuid,
  p_expires_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_member_count integer;
  v_existing_vote_id uuid;
  v_new_vote_id uuid;
BEGIN
  IF p_target_user_id = p_initiator_user_id THEN
    RAISE EXCEPTION 'Cannot initiate a removal vote against yourself' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('kick_vote:' || p_room_id::text));

  IF NOT EXISTS (
    SELECT 1 FROM public.study_room_members m
    WHERE m.room_id = p_room_id AND m.user_id = p_initiator_user_id
  ) THEN
    RAISE EXCEPTION 'Join the room before starting a vote' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.study_room_members m
    WHERE m.room_id = p_room_id AND m.user_id = p_target_user_id
  ) THEN
    RAISE EXCEPTION 'Target participant is no longer in this room' USING ERRCODE = 'P0002';
  END IF;

  -- Close any expired open votes in this room first
  UPDATE public.kick_votes
  SET status = 'expired',
      resolved_at = v_now
  WHERE room_id = p_room_id
    AND status = 'open'
    AND expires_at <= v_now;

  -- Rate limit: 1 initiated vote per user per room per 60 seconds
  IF EXISTS (
    SELECT 1 FROM public.kick_votes kv
    WHERE kv.room_id = p_room_id
      AND kv.initiator_user_id = p_initiator_user_id
      AND kv.created_at >= v_now - interval '60 seconds'
  ) THEN
    RAISE EXCEPTION 'Please wait before initiating another vote' USING ERRCODE = '54000';
  END IF;

  SELECT kv.id INTO v_existing_vote_id
  FROM public.kick_votes kv
  WHERE kv.room_id = p_room_id
    AND kv.target_user_id = p_target_user_id
    AND kv.status = 'open'
  LIMIT 1;

  IF v_existing_vote_id IS NOT NULL THEN
    RAISE EXCEPTION 'A removal vote is already active for this participant' USING ERRCODE = '23505';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.study_room_members m
  WHERE m.room_id = p_room_id;

  IF v_member_count < 3 THEN
    RAISE EXCEPTION 'At least 3 active room members are required for a majority removal vote'
      USING ERRCODE = '22023';
  END IF;

  v_new_vote_id := gen_random_uuid();

  INSERT INTO public.kick_votes (
    id, room_id, target_user_id, initiator_user_id, status, active_member_count, yes_count, expires_at
  )
  VALUES (
    v_new_vote_id, p_room_id, p_target_user_id, p_initiator_user_id, 'open', v_member_count, 1, p_expires_at
  );

  INSERT INTO public.kick_vote_ballots (vote_id, voter_user_id, choice)
  VALUES (v_new_vote_id, p_initiator_user_id, 'yes');

  RETURN jsonb_build_object(
    'vote_id', v_new_vote_id,
    'room_id', p_room_id,
    'target_user_id', p_target_user_id,
    'status', 'open',
    'yes_count', 1,
    'active_member_count', v_member_count,
    'expires_at', p_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.initiate_kick_vote_atomic(uuid, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.initiate_kick_vote_atomic(uuid, uuid, uuid, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.cast_kick_vote_atomic(
  p_vote_id uuid,
  p_voter_user_id uuid,
  p_choice text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_vote public.kick_votes%ROWTYPE;
  v_live_member_count integer;
  v_yes_count integer;
  v_livekit_room_name text;
BEGIN
  IF p_choice NOT IN ('yes', 'no') THEN
    RAISE EXCEPTION 'Choice must be yes or no' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_vote
  FROM public.kick_votes kv
  WHERE kv.id = p_vote_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vote not found' USING ERRCODE = 'P0002';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('kick_vote:' || v_vote.room_id::text));

  -- Refresh after acquiring room lock
  SELECT * INTO v_vote
  FROM public.kick_votes kv
  WHERE kv.id = p_vote_id
  FOR UPDATE;

  IF v_vote.status <> 'open' THEN
    RAISE EXCEPTION 'Vote is no longer open' USING ERRCODE = '54000';
  END IF;

  IF v_vote.expires_at <= v_now THEN
    UPDATE public.kick_votes
    SET status = 'expired',
        resolved_at = v_now
    WHERE id = p_vote_id AND status = 'open';

    RETURN jsonb_build_object(
      'vote_id', v_vote.id,
      'room_id', v_vote.room_id,
      'target_user_id', v_vote.target_user_id,
      'status', 'expired',
      'yes_count', v_vote.yes_count,
      'active_member_count', v_vote.active_member_count,
      'expires_at', v_vote.expires_at
    );
  END IF;

  IF v_vote.target_user_id = p_voter_user_id THEN
    RAISE EXCEPTION 'You cannot vote in a removal poll targeting yourself' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.study_room_members m
    WHERE m.room_id = v_vote.room_id AND m.user_id = p_voter_user_id
  ) THEN
    RAISE EXCEPTION 'Not an active room member' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.kick_vote_ballots (vote_id, voter_user_id, choice)
  VALUES (p_vote_id, p_voter_user_id, p_choice);

  -- Evaluate majority dynamically against active room members currently present
  SELECT count(*) INTO v_live_member_count
  FROM public.study_room_members m
  WHERE m.room_id = v_vote.room_id;
  v_live_member_count := GREATEST(2, v_live_member_count);

  SELECT count(*) INTO v_yes_count
  FROM public.kick_vote_ballots b
  JOIN public.study_room_members m
    ON m.room_id = v_vote.room_id AND m.user_id = b.voter_user_id
  WHERE b.vote_id = p_vote_id
    AND b.choice = 'yes';

  IF v_yes_count * 2 > v_live_member_count THEN
    UPDATE public.kick_votes
    SET yes_count = v_yes_count,
        active_member_count = v_live_member_count,
        status = 'passed',
        resolved_at = v_now
    WHERE id = p_vote_id;

    INSERT INTO public.room_bans (room_id, banned_user_id, reason)
    VALUES (v_vote.room_id, v_vote.target_user_id, 'democratic_vote')
    ON CONFLICT (room_id, banned_user_id) DO NOTHING;

    PERFORM public.leave_study_room(v_vote.target_user_id, v_vote.room_id);

    SELECT r.livekit_room_name INTO v_livekit_room_name
    FROM public.study_rooms r
    WHERE r.id = v_vote.room_id;

    RETURN jsonb_build_object(
      'vote_id', v_vote.id,
      'room_id', v_vote.room_id,
      'target_user_id', v_vote.target_user_id,
      'status', 'passed',
      'yes_count', v_yes_count,
      'active_member_count', v_live_member_count,
      'expires_at', v_vote.expires_at,
      'livekit_room_name', v_livekit_room_name
    );
  END IF;

  UPDATE public.kick_votes
  SET yes_count = v_yes_count,
      active_member_count = v_live_member_count
  WHERE id = p_vote_id;

  RETURN jsonb_build_object(
    'vote_id', v_vote.id,
    'room_id', v_vote.room_id,
    'target_user_id', v_vote.target_user_id,
    'status', 'open',
    'yes_count', v_yes_count,
    'active_member_count', v_live_member_count,
    'expires_at', v_vote.expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cast_kick_vote_atomic(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cast_kick_vote_atomic(uuid, uuid, text) TO service_role;

-- Atomic quiz grading + session completion RPC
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
      study_context = NULL,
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

-- ----------------------------------------------------------------------------
-- 6. Tighter Check Constraints, Realtime CDC & Automated Cleanup
-- ----------------------------------------------------------------------------
ALTER TABLE public.wellbeing_reports
  DROP CONSTRAINT IF EXISTS wellbeing_reports_days_analyzed_range;
ALTER TABLE public.wellbeing_reports
  ADD CONSTRAINT wellbeing_reports_days_analyzed_range
  CHECK (days_analyzed BETWEEN 7 AND 14);

CREATE OR REPLACE FUNCTION private.is_valid_quiz_questions(p_questions jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
  v_type text;
  v_idx integer;
BEGIN
  IF p_questions IS NULL OR jsonb_typeof(p_questions) <> 'array' OR jsonb_array_length(p_questions) <> 10 THEN
    RETURN false;
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_questions)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RETURN false;
    END IF;

    v_type := v_item ->> 'type';
    IF v_type NOT IN ('mcq', 'short_answer') THEN
      RETURN false;
    END IF;

    IF COALESCE(char_length(btrim(v_item ->> 'prompt')), 0) = 0
      OR COALESCE(char_length(btrim(v_item ->> 'explanation')), 0) = 0 THEN
      RETURN false;
    END IF;

    IF v_type = 'mcq' THEN
      IF jsonb_typeof(v_item -> 'options') <> 'array' OR jsonb_array_length(v_item -> 'options') <> 4 THEN
        RETURN false;
      END IF;
      IF jsonb_typeof(v_item -> 'correctOptionIndex') <> 'number' THEN
        RETURN false;
      END IF;
      v_idx := (v_item ->> 'correctOptionIndex')::integer;
      IF v_idx < 0 OR v_idx > 3 THEN
        RETURN false;
      END IF;
    END IF;
  END LOOP;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION private.is_valid_quiz_questions(jsonb) FROM PUBLIC, anon, authenticated;

ALTER TABLE public.study_ai_quizzes
  DROP CONSTRAINT IF EXISTS study_ai_quizzes_valid_structure;
ALTER TABLE public.study_ai_quizzes
  ADD CONSTRAINT study_ai_quizzes_valid_structure
  CHECK (private.is_valid_quiz_questions(questions));

-- Publish membership & room status changes cleanly via Postgres Realtime CDC
ALTER TABLE public.study_room_members REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'study_room_members'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.study_room_members;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'study_rooms'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.study_rooms;
    END IF;
  END IF;
END
$$;

-- Server-side cleanup function for expired study context, rate limits, rooms, queue & votes
CREATE OR REPLACE FUNCTION public.cleanup_expired_state()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_purged_contexts integer := 0;
  v_expired_votes integer := 0;
  v_closed_rooms integer := 0;
  v_expired_queue integer := 0;
  v_pruned_limits integer := 0;
BEGIN
  UPDATE public.study_ai_sessions
  SET study_context = NULL,
      updated_at = v_now
  WHERE study_context IS NOT NULL
    AND context_expires_at IS NOT NULL
    AND context_expires_at <= v_now;
  GET DIAGNOSTICS v_purged_contexts = ROW_COUNT;

  UPDATE public.kick_votes
  SET status = 'expired',
      resolved_at = v_now
  WHERE status = 'open'
    AND expires_at <= v_now;
  GET DIAGNOSTICS v_expired_votes = ROW_COUNT;

  UPDATE public.study_rooms r
  SET status = 'ended',
      updated_at = v_now
  WHERE r.status = 'active'
    AND (
      (r.active_until IS NOT NULL AND r.active_until <= v_now)
      OR NOT EXISTS (
        SELECT 1 FROM public.study_room_members m WHERE m.room_id = r.id
      )
    );
  GET DIAGNOSTICS v_closed_rooms = ROW_COUNT;

  UPDATE public.matchmaking_queue
  SET status = 'cancelled',
      updated_at = v_now
  WHERE status = 'waiting'
    AND last_heartbeat_at < v_now - interval '2 minutes';
  GET DIAGNOSTICS v_expired_queue = ROW_COUNT;

  DELETE FROM private.api_rate_limits
  WHERE window_start < v_now - interval '24 hours';
  GET DIAGNOSTICS v_pruned_limits = ROW_COUNT;

  RETURN jsonb_build_object(
    'purged_contexts', v_purged_contexts,
    'expired_votes', v_expired_votes,
    'closed_rooms', v_closed_rooms,
    'expired_queue', v_expired_queue,
    'pruned_limits', v_pruned_limits
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_state() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_state() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('studysync_cleanup_expired_state');
    PERFORM cron.schedule(
      'studysync_cleanup_expired_state',
      '*/5 * * * *',
      'SELECT public.cleanup_expired_state();'
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    -- pg_cron may be unavailable on unmanaged/local instances; Edge functions invoke cleanup opportunistically
    NULL;
END
$$;

-- Safe rate-limit refund helper when an upstream AI call fails transiently (502/timeout)
CREATE OR REPLACE FUNCTION public.refund_rate_limit(
  p_user_id uuid,
  p_endpoint text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE private.api_rate_limits
  SET request_count = request_count - 1
  WHERE user_id = p_user_id
    AND endpoint = p_endpoint
    AND request_count > 1;

  IF NOT FOUND THEN
    DELETE FROM private.api_rate_limits
    WHERE user_id = p_user_id
      AND endpoint = p_endpoint
      AND request_count <= 1;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.refund_rate_limit(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_rate_limit(uuid, text) TO service_role;
