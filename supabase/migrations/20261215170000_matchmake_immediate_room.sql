-- ============================================================================
-- Migration: Immediate Open-Room Matchmaking in `public.matchmake_niche_room`
-- ============================================================================
-- Replaces the 5-peer waiting gate with immediate room placement:
--   1. Idempotently returns any active, non-expired, unbanned room the user
--      already belongs to.
--   2. Otherwise joins the oldest active open (`is_private = false`,
--      `status = 'active'`, `active_until > now()`) room in the same
--      `study_niche` with fewer than `max_participants` members where the
--      user has no `public.room_bans` row, inserting them as `'member'`.
--   3. If no open room exists for that `study_niche`, immediately creates a
--      new open room (`is_private = false`, `status = 'active'`,
--      `host_id = p_user_id`, `max_participants = 6`), inserts the user into
--      `public.study_room_members` as `'host'`, marks their `matchmaking_queue`
--      row as `'matched'`, and returns the new room.
-- Security preserved:
--   - `private.enforce_study_room_member_cap` trigger remains active on inserts.
--   - `public.room_bans` exclusion remains enforced.
--   - Unified `pg_advisory_xact_lock` namespace shared with `join_open_study_room`.
--   - Executable exclusively by `service_role` (`SET search_path = ''`).
-- ============================================================================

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

  -- Unified niche advisory lock shared with `join_open_study_room`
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

  -- 1. If already in an active non-expired study room, sync queue & return idempotently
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
    INSERT INTO public.matchmaking_queue (
      user_id, study_niche, status, matched_room_id, last_heartbeat_at
    )
    VALUES (p_user_id, v_niche, 'matched', v_existing_room_id, v_now)
    ON CONFLICT (user_id) DO UPDATE SET
      study_niche = EXCLUDED.study_niche,
      status = 'matched',
      matched_room_id = EXCLUDED.matched_room_id,
      last_heartbeat_at = v_now,
      updated_at = v_now;

    SELECT count(*) INTO v_member_count
    FROM public.study_room_members m
    WHERE m.room_id = v_existing_room_id;

    RETURN jsonb_build_object(
      'status', 'matched',
      'room_id', v_existing_room_id,
      'created_new_room', false,
      'study_niche', v_niche,
      'member_count', v_member_count,
      'matched_user_ids', jsonb_build_array(p_user_id)
    );
  END IF;

  -- Expire stale waiting queue entries (> 2 minutes without heartbeat)
  UPDATE public.matchmaking_queue
  SET status = 'cancelled',
      updated_at = v_now
  WHERE status = 'waiting'
    AND last_heartbeat_at < v_now - interval '2 minutes';

  -- 2. Join an existing active, open room in the exact same niche with < max_participants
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

    INSERT INTO public.matchmaking_queue (
      user_id, study_niche, status, matched_room_id, last_heartbeat_at
    )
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
      'created_new_room', false,
      'study_niche', v_niche,
      'member_count', v_member_count,
      'matched_user_ids', jsonb_build_array(p_user_id)
    );
  END IF;

  -- 3. No open room available: immediately create one and place user as host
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
    p_user_id,
    v_niche::text || ' Study Room',
    v_niche,
    false,
    6,
    'active',
    'studysync-' || replace(v_new_room_id::text, '-', ''),
    v_now + interval '2 hours'
  );

  INSERT INTO public.study_room_members (room_id, user_id, role)
  VALUES (v_new_room_id, p_user_id, 'host')
  ON CONFLICT (room_id, user_id) DO NOTHING;

  INSERT INTO public.matchmaking_queue (
    user_id, study_niche, status, matched_room_id, enqueued_at, last_heartbeat_at
  )
  VALUES (p_user_id, v_niche, 'matched', v_new_room_id, v_now, v_now)
  ON CONFLICT (user_id) DO UPDATE SET
    study_niche = EXCLUDED.study_niche,
    status = 'matched',
    matched_room_id = EXCLUDED.matched_room_id,
    enqueued_at = v_now,
    last_heartbeat_at = v_now,
    updated_at = v_now;

  SELECT count(*) INTO v_member_count
  FROM public.study_room_members m
  WHERE m.room_id = v_new_room_id;

  RETURN jsonb_build_object(
    'status', 'matched',
    'room_id', v_new_room_id,
    'created_new_room', true,
    'study_niche', v_niche,
    'member_count', v_member_count,
    'matched_user_ids', jsonb_build_array(p_user_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.matchmake_niche_room(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.matchmake_niche_room(uuid) TO service_role;

-- Serialize room exits with matchmaking on the room's niche lock so leaving as
-- the last solo host always marks the room ended before another peer can join it.
CREATE OR REPLACE FUNCTION public.leave_study_room(p_user_id uuid, p_room_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_room_niche public.study_niche;
  v_remaining integer;
  v_next_host_id uuid;
  v_now timestamptz := timezone('utc', now());
BEGIN
  SELECT r.study_niche
  INTO v_room_niche
  FROM public.study_rooms r
  WHERE r.id = p_room_id;

  IF v_room_niche IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('matchmake:' || v_room_niche::text));
  END IF;

  DELETE FROM public.study_room_members
  WHERE room_id = p_room_id AND user_id = p_user_id;

  UPDATE public.matchmaking_queue
  SET status = 'cancelled',
      matched_room_id = NULL,
      updated_at = v_now
  WHERE user_id = p_user_id
    AND matched_room_id = p_room_id;

  SELECT count(*) INTO v_remaining
  FROM public.study_room_members
  WHERE room_id = p_room_id;

  IF v_remaining = 0 THEN
    UPDATE public.study_rooms
    SET status = 'ended',
        updated_at = v_now
    WHERE id = p_room_id;
    RETURN;
  END IF;

  -- Promote earliest remaining member if leaving user was the room host
  IF EXISTS (
    SELECT 1 FROM public.study_rooms r
    WHERE r.id = p_room_id AND r.host_id = p_user_id
  ) THEN
    SELECT m.user_id INTO v_next_host_id
    FROM public.study_room_members m
    WHERE m.room_id = p_room_id
    ORDER BY m.joined_at ASC
    LIMIT 1;

    IF v_next_host_id IS NOT NULL THEN
      UPDATE public.study_room_members
      SET role = 'host'
      WHERE room_id = p_room_id AND user_id = v_next_host_id;

      UPDATE public.study_rooms
      SET host_id = v_next_host_id,
          updated_at = v_now
      WHERE id = p_room_id;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.leave_study_room(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leave_study_room(uuid, uuid) TO service_role;

-- Returns active open study rooms in the authenticated user's niche with live
-- aggregate member counts and non-PII host display names without opening raw
-- `study_room_members` row SELECT access to non-members.
CREATE OR REPLACE FUNCTION public.get_open_study_rooms(
  p_niche public.study_niche DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  title text,
  study_niche public.study_niche,
  max_participants integer,
  member_count integer,
  host_display_name text,
  active_until timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_user_niche public.study_niche;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT p.study_niche
  INTO v_user_niche
  FROM public.profiles p
  WHERE p.id = v_uid;

  IF v_user_niche IS NULL THEN
    RETURN;
  END IF;

  IF p_niche IS NOT NULL AND p_niche <> v_user_niche THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.title,
    r.study_niche,
    r.max_participants,
    count(m.user_id)::integer AS member_count,
    COALESCE(pc.display_name, 'Study Peer') AS host_display_name,
    r.active_until,
    r.created_at
  FROM public.study_rooms r
  JOIN public.study_room_members m
    ON m.room_id = r.id
  LEFT JOIN public.public_profile_cards pc
    ON pc.id = r.host_id
  WHERE r.status = 'active'
    AND r.is_private = false
    AND r.study_niche = v_user_niche
    AND (r.active_until IS NULL OR r.active_until > v_now)
    AND NOT EXISTS (
      SELECT 1 FROM public.room_bans b
      WHERE b.room_id = r.id AND b.banned_user_id = v_uid
    )
  GROUP BY
    r.id,
    r.title,
    r.study_niche,
    r.max_participants,
    pc.display_name,
    r.active_until,
    r.created_at
  HAVING count(m.user_id) BETWEEN 1 AND (r.max_participants - 1)
  ORDER BY r.created_at DESC, r.id DESC
  LIMIT 15;
END;
$$;

REVOKE ALL ON FUNCTION public.get_open_study_rooms(public.study_niche) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_open_study_rooms(public.study_niche) TO authenticated, service_role;
