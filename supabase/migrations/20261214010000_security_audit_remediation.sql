-- ============================================================================
-- Migration 0010: Security Audit Remediation (RLS, Realtime, & Constraints)
-- ============================================================================

-- 1. H1: Revoke direct client SELECT on `study_ai_quizzes` so users cannot read
--    answer keys (`correctOptionIndex`, `keyConcepts`) before submitting.
REVOKE SELECT ON public.study_ai_quizzes FROM authenticated;
DROP POLICY IF EXISTS "study_ai_quizzes_owner_select" ON public.study_ai_quizzes;

-- 2. H2: Lock down `study_ai_sessions` against direct client INSERT/UPDATE
--    (prevents score forgery, status manipulation, and study_context injection).
REVOKE INSERT, UPDATE ON public.study_ai_sessions FROM authenticated;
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

-- Narrowly scoped RPC for abandoning an active study session safely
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
    AND status = 'active';
END;
$$;

REVOKE ALL ON FUNCTION public.abandon_study_session(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.abandon_study_session(uuid) TO authenticated;

-- 3. H3: Prevent arbitrary room hijacking/deletion or unilateral member kicking
--    by locking `study_rooms` and `study_room_members` to server-side RPCs.
REVOKE INSERT, UPDATE, DELETE ON public.study_rooms FROM authenticated;
DROP POLICY IF EXISTS "study_rooms_insert_host" ON public.study_rooms;
DROP POLICY IF EXISTS "study_rooms_update_host" ON public.study_rooms;
DROP POLICY IF EXISTS "study_rooms_delete_host" ON public.study_rooms;

REVOKE DELETE ON public.study_room_members FROM authenticated;
DROP POLICY IF EXISTS "study_room_members_delete_self_or_host" ON public.study_room_members;

-- 4. M1: Restrict direct `SELECT` on `public.profiles` to public non-PII columns
--    only, and provide `get_my_profile()` RPC for full owner profile hydration.
REVOKE SELECT ON public.profiles FROM authenticated;
GRANT SELECT (id, display_name, study_niche, avatar_url) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS SETOF public.profiles
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.*
  FROM public.profiles AS p
  WHERE p.id = (select auth.uid());
$$;

REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- 5. M5: Allow both legacy v1: (SHA-256) and v2: (HKDF) AES-256-GCM ciphertexts
ALTER TABLE public.wellbeing_logs
  DROP CONSTRAINT IF EXISTS wellbeing_logs_encrypted_format;
ALTER TABLE public.wellbeing_logs
  ADD CONSTRAINT wellbeing_logs_encrypted_format CHECK (
    encrypted_reflection IS NULL
    OR encrypted_reflection LIKE 'v1:%'
    OR encrypted_reflection LIKE 'v2:%'
  );

-- 6. M7: Tighten `profiles.avatar_url` to reject private/loopback IPs and non-domain hosts
UPDATE public.profiles
SET avatar_url = NULL
WHERE avatar_url IS NOT NULL
  AND (
    avatar_url !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s]*)?$'
    OR avatar_url ~* '^https://(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|0\.|\[::1\])'
  );

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_avatar_url_https;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_avatar_url_https CHECK (
    avatar_url IS NULL
    OR (
      avatar_url ~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s]*)?$'
      AND avatar_url !~* '^https://(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|0\.|\[::1\])'
    )
  );

-- Apply the same host guard in handle_new_user()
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
  IF v_raw_avatar IS NOT NULL
     AND v_raw_avatar ~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s]*)?$'
     AND v_raw_avatar !~* '^https://(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|0\.|\[::1\])' THEN
    v_avatar_url := v_raw_avatar;
  END IF;

  INSERT INTO public.profiles (id, display_name, study_niche, avatar_url)
  VALUES (NEW.id, v_display_name, v_niche, v_avatar_url)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 7. L1: Constrain `focus_mode_preferences.whitelisted_apps` to known IDs and max count
UPDATE public.focus_mode_preferences
SET whitelisted_apps = ARRAY['phone', 'messages', 'calculator', 'emergency']::text[]
WHERE cardinality(whitelisted_apps) > 10
   OR NOT (whitelisted_apps <@ ARRAY['phone', 'messages', 'calculator', 'emergency', 'clock']::text[]);

ALTER TABLE public.focus_mode_preferences
  DROP CONSTRAINT IF EXISTS focus_mode_preferences_whitelisted_apps_check;
ALTER TABLE public.focus_mode_preferences
  ADD CONSTRAINT focus_mode_preferences_whitelisted_apps_check CHECK (
    cardinality(whitelisted_apps) <= 10
    AND whitelisted_apps <@ ARRAY['phone', 'messages', 'calculator', 'emergency', 'clock']::text[]
  );

-- 8. L5: Upgrade advisory locks in matchmaking/join RPCs from 32-bit hashtext
--    to 64-bit hashtextextended to avoid cross-room/niche lock collisions.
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

  PERFORM pg_advisory_xact_lock(hashtextextended('matchmake:' || v_niche::text, 0));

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

  UPDATE public.matchmaking_queue
  SET status = 'cancelled',
      updated_at = v_now
  WHERE status = 'waiting'
    AND updated_at < v_now - interval '10 minutes';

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

  PERFORM pg_advisory_xact_lock(hashtextextended('join_room:' || p_room_id::text, 0));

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

-- 9. H4: Enforce RLS on private Realtime Broadcast topics (`room:*`, `matchmaking:*`)
--    and block client-authored broadcast spoofing.
DO $$
BEGIN
  IF to_regclass('realtime.messages') IS NOT NULL THEN
    ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "realtime_messages_select_authorized" ON realtime.messages;
    CREATE POLICY "realtime_messages_select_authorized"
      ON realtime.messages
      FOR SELECT
      TO authenticated
      USING (
        (select auth.uid()) IS NOT NULL
        AND (
          (
            realtime.topic() ~* '^room:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
            AND private.is_room_member(split_part(realtime.topic(), ':', 2)::uuid)
          )
          OR (
            realtime.topic() LIKE 'matchmaking:%'
            AND EXISTS (
              SELECT 1 FROM public.profiles p
              WHERE p.id = (select auth.uid())
                AND ('matchmaking:' || p.study_niche::text) = realtime.topic()
            )
          )
        )
      );

    DROP POLICY IF EXISTS "realtime_messages_deny_client_insert" ON realtime.messages;
    CREATE POLICY "realtime_messages_deny_client_insert"
      ON realtime.messages
      FOR INSERT
      TO authenticated, anon
      WITH CHECK (false);
  END IF;
END
$$;
