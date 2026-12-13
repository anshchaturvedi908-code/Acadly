-- ============================================================================
-- Migration 0009: Security Audit Hardening, Race-Condition Locks & Cleanup
-- ============================================================================

-- 1. Drop legacy plaintext `wellbeing_checkins` table (replaced by AES-256-GCM `wellbeing_logs`)
DROP TABLE IF EXISTS public.wellbeing_checkins CASCADE;

-- 2. Enforce at most ONE active open kick vote per (room_id, target_user_id)
CREATE UNIQUE INDEX IF NOT EXISTS idx_kick_votes_unique_open_target
  ON public.kick_votes (room_id, target_user_id)
  WHERE status = 'open';

-- Restrict client-side SELECT on `kick_votes` to active open votes only
DROP POLICY IF EXISTS "kick_votes_select_room_member" ON public.kick_votes;
CREATE POLICY "kick_votes_select_room_member"
  ON public.kick_votes
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) IS NOT NULL
    AND status = 'open'
    AND private.is_room_member(room_id)
  );

-- 3. Disallow direct client INSERT/UPDATE on `study_room_members`; joins must go
--    through atomic server-side `matchmake_niche_room` or `join_open_study_room` RPCs
--    enforcing exact study_niche match, capacity cap <= 6, and session room_bans.
DROP POLICY IF EXISTS "study_room_members_insert_self" ON public.study_room_members;
REVOKE INSERT, UPDATE ON public.study_room_members FROM authenticated;

-- 4. Support Google OAuth `picture` fallback in `handle_new_user()`
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_name text;
  v_display_name text;
  v_raw_niche text;
  v_niche public.study_niche;
  v_raw_avatar text;
  v_avatar_url text;
BEGIN
  v_raw_name := COALESCE(
    NEW.raw_user_meta_data ->> 'display_name',
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'name'
  );

  IF v_raw_name IS NOT NULL THEN
    v_raw_name := left(btrim(v_raw_name), 50);
    IF char_length(v_raw_name) >= 2 THEN
      v_display_name := v_raw_name;
    END IF;
  END IF;

  v_raw_niche := NEW.raw_user_meta_data ->> 'study_niche';
  IF v_raw_niche = ANY (ARRAY['Engineering', 'Medical', 'UPSC', 'Coding', 'Finance', 'Law', 'Other']) THEN
    v_niche := v_raw_niche::public.study_niche;
  END IF;

  v_raw_avatar := COALESCE(
    NEW.raw_user_meta_data ->> 'avatar_url',
    NEW.raw_user_meta_data ->> 'picture'
  );
  IF v_raw_avatar IS NOT NULL AND v_raw_avatar ~* '^https://[^\s]+$' THEN
    v_avatar_url := v_raw_avatar;
  END IF;

  INSERT INTO public.profiles (id, display_name, study_niche, avatar_url)
  VALUES (NEW.id, v_display_name, v_niche, v_avatar_url)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 5. Upgrade `matchmake_niche_room` to prune expired/empty rooms and stale niches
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

  -- Serialize matchmaking per niche to prevent race conditions or >6 overflow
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

  -- 2. Join an active public room in the exact same niche with < cap members (not banned)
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

    INSERT INTO public.matchmaking_queue (user_id, study_niche, status, matched_room_id)
    VALUES (p_user_id, v_niche, 'matched', v_open_room_id)
    ON CONFLICT (user_id) DO UPDATE SET
      study_niche = EXCLUDED.study_niche,
      status = 'matched',
      matched_room_id = EXCLUDED.matched_room_id,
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

  -- 3. Expire stale queue entries (> 10 minutes without match)
  UPDATE public.matchmaking_queue
  SET status = 'cancelled',
      updated_at = v_now
  WHERE status = 'waiting'
    AND updated_at < v_now - interval '10 minutes';

  -- Enqueue current user cleanly
  INSERT INTO public.matchmaking_queue (user_id, study_niche, status, matched_room_id, enqueued_at)
  VALUES (p_user_id, v_niche, 'waiting', NULL, v_now)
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
    updated_at = v_now;

  -- Collect up to 6 waiting users whose profile still matches v_niche
  SELECT array_agg(q.user_id ORDER BY q.enqueued_at ASC)
  INTO v_waiting_ids
  FROM (
    SELECT mq.user_id, mq.enqueued_at
    FROM public.matchmaking_queue mq
    JOIN public.profiles pr ON pr.id = mq.user_id
    WHERE mq.study_niche = v_niche
      AND pr.study_niche = v_niche
      AND mq.status = 'waiting'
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
      livekit_room_name
    )
    VALUES (
      v_new_room_id,
      v_waiting_ids[1],
      v_niche::text || ' Study Room',
      v_niche,
      false,
      6,
      'active',
      'studysync-' || replace(v_new_room_id::text, '-', '')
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

-- 6. Atomic open-room join RPC enforcing niche match, ban check, and 6-person lock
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

  PERFORM pg_advisory_xact_lock(hashtext('join_room:' || p_room_id::text));

  SELECT r.id, r.study_niche, r.is_private, r.status, r.max_participants, r.active_until
  INTO v_room
  FROM public.study_rooms r
  WHERE r.id = p_room_id;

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

  INSERT INTO public.matchmaking_queue (user_id, study_niche, status, matched_room_id)
  VALUES (p_user_id, v_user_niche, 'matched', p_room_id)
  ON CONFLICT (user_id) DO UPDATE SET
    study_niche = EXCLUDED.study_niche,
    status = 'matched',
    matched_room_id = EXCLUDED.matched_room_id,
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

-- 7. Upgrade `leave_study_room` to promote next host if host leaves or close empty rooms
CREATE OR REPLACE FUNCTION public.leave_study_room(p_user_id uuid, p_room_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_remaining integer;
  v_next_host_id uuid;
  v_now timestamptz := timezone('utc', now());
BEGIN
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

-- 8. Harden `counselor_bookings` RLS & enforce partial unique slot constraint
CREATE UNIQUE INDEX IF NOT EXISTS idx_counselor_bookings_active_unique
  ON public.counselor_bookings (user_id, counselor_id, preferred_slot)
  WHERE status IN ('requested', 'confirmed');

REVOKE DELETE ON public.counselor_bookings FROM authenticated;

DROP POLICY IF EXISTS "counselor_bookings_owner_all" ON public.counselor_bookings;
DROP POLICY IF EXISTS "counselor_bookings_select_own" ON public.counselor_bookings;
DROP POLICY IF EXISTS "counselor_bookings_insert_own" ON public.counselor_bookings;
DROP POLICY IF EXISTS "counselor_bookings_cancel_own" ON public.counselor_bookings;

CREATE POLICY "counselor_bookings_select_own"
  ON public.counselor_bookings
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "counselor_bookings_insert_own"
  ON public.counselor_bookings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND status = 'requested'
    AND EXISTS (
      SELECT 1 FROM public.counselors c
      WHERE c.id = counselor_id
        AND c.verified = true
        AND c.next_available_slot = preferred_slot
        AND (
          array_length(c.languages, 1) IS NULL
          OR preferred_language = ANY (c.languages)
        )
    )
  );

CREATE POLICY "counselor_bookings_cancel_own"
  ON public.counselor_bookings
  FOR UPDATE
  TO authenticated
  USING (
    user_id = (select auth.uid())
    AND status = 'requested'
  )
  WITH CHECK (
    user_id = (select auth.uid())
    AND status = 'cancelled'
  );

-- 9. Guard `check_rate_limit` bounds safely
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
  v_max integer := GREATEST(1, COALESCE(p_max_requests, 1));
  v_window integer := GREATEST(1, COALESCE(p_window_seconds, 60));
  v_cutoff timestamptz := v_now - make_interval(secs => v_window);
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

  IF v_count > v_max THEN
    v_retry_after := GREATEST(
      1,
      ceil(EXTRACT(EPOCH FROM (v_window_start + make_interval(secs => v_window) - v_now)))::integer
    );
    RETURN jsonb_build_object(
      'allowed', false,
      'remaining', 0,
      'retry_after', v_retry_after
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'remaining', GREATEST(0, v_max - v_count),
    'retry_after', 0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(uuid, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(uuid, text, integer, integer)
  TO service_role;
