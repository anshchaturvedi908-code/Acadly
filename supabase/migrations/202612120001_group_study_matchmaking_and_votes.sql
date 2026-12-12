-- ============================================================================
-- Migration 0004: Group Study Matchmaking, LiveKit Rooms, Bans, & Kick Votes
-- ============================================================================
-- Privacy & Security guarantees:
--   1. RLS enabled on all tables; `anon` & `PUBLIC` access revoked.
--   2. `kick_votes` hides `initiator_user_id` from clients via an anonymous
--      `room_kick_votes_public` view; `kick_vote_ballots` is owner-only.
--   3. `room_bans` blocks banned users from rejoining at both RLS and RPC layers.
--   4. Atomic matchmaking RPC uses `pg_advisory_xact_lock` per `study_niche`
--      and is executable ONLY by `service_role` (Edge Functions).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend `study_rooms` for LiveKit & 5-6 Person Matchmaking
-- ----------------------------------------------------------------------------
ALTER TABLE public.study_rooms
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'ended')),
  ADD COLUMN IF NOT EXISTS livekit_room_name text;

-- Backfill unique LiveKit room names for any existing rows
UPDATE public.study_rooms
SET livekit_room_name = 'studysync-' || replace(id::text, '-', '')
WHERE livekit_room_name IS NULL;

ALTER TABLE public.study_rooms
  ALTER COLUMN livekit_room_name SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'study_rooms_livekit_room_name_key'
  ) THEN
    ALTER TABLE public.study_rooms
      ADD CONSTRAINT study_rooms_livekit_room_name_key UNIQUE (livekit_room_name);
  END IF;
END
$$;

ALTER TABLE public.study_rooms
  ALTER COLUMN max_participants SET DEFAULT 6;

ALTER TABLE public.study_rooms
  DROP CONSTRAINT IF EXISTS study_rooms_max_participants_check;

ALTER TABLE public.study_rooms
  ADD CONSTRAINT study_rooms_max_participants_check
  CHECK (max_participants BETWEEN 2 AND 6);

-- Partial covering index for open matchmaking room discovery
CREATE INDEX IF NOT EXISTS idx_study_rooms_matchmaking_open
  ON public.study_rooms (study_niche, created_at ASC, id ASC)
  INCLUDE (livekit_room_name, max_participants)
  WHERE status = 'active' AND is_private = false;

-- ----------------------------------------------------------------------------
-- 2. Matchmaking Queue
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.matchmaking_queue (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  study_niche public.study_niche NOT NULL,
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'matched', 'cancelled')),
  matched_room_id uuid REFERENCES public.study_rooms(id) ON DELETE SET NULL,
  enqueued_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_matchmaking_queue_niche_waiting
  ON public.matchmaking_queue (study_niche, enqueued_at ASC, user_id)
  WHERE status = 'waiting';

CREATE INDEX IF NOT EXISTS idx_matchmaking_queue_matched_room_id
  ON public.matchmaking_queue (matched_room_id)
  WHERE matched_room_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_matchmaking_queue_updated_at ON public.matchmaking_queue;
CREATE TRIGGER trg_matchmaking_queue_updated_at
  BEFORE UPDATE ON public.matchmaking_queue
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.matchmaking_queue ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.matchmaking_queue FROM PUBLIC, anon;
GRANT SELECT, DELETE ON public.matchmaking_queue TO authenticated;

DROP POLICY IF EXISTS "matchmaking_queue_select_own" ON public.matchmaking_queue;
CREATE POLICY "matchmaking_queue_select_own"
  ON public.matchmaking_queue
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "matchmaking_queue_delete_own" ON public.matchmaking_queue;
CREATE POLICY "matchmaking_queue_delete_own"
  ON public.matchmaking_queue
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 3. Room Bans (Session-Scoped Ban Enforcement)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_bans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.study_rooms(id) ON DELETE CASCADE,
  banned_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT 'democratic_vote' CHECK (char_length(reason) <= 120),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT room_bans_room_user_unique UNIQUE (room_id, banned_user_id)
);

CREATE INDEX IF NOT EXISTS idx_room_bans_banned_user_id
  ON public.room_bans (banned_user_id);

ALTER TABLE public.room_bans ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.room_bans FROM PUBLIC, anon;
GRANT SELECT ON public.room_bans TO authenticated;

DROP POLICY IF EXISTS "room_bans_select_relevant" ON public.room_bans;
CREATE POLICY "room_bans_select_relevant"
  ON public.room_bans
  FOR SELECT
  TO authenticated
  USING (
    banned_user_id = (select auth.uid())
    OR private.is_room_member(room_id)
  );

-- Harden study_room_members INSERT policy to block banned users & enforce capacity
DROP POLICY IF EXISTS "study_room_members_insert_self" ON public.study_room_members;
CREATE POLICY "study_room_members_insert_self"
  ON public.study_room_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.room_bans b
      WHERE b.room_id = study_room_members.room_id
        AND b.banned_user_id = (select auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.study_rooms r
      WHERE r.id = study_room_members.room_id
        AND r.status = 'active'
        AND (r.is_private = false OR r.host_id = (select auth.uid()))
        AND (
          SELECT count(*) FROM public.study_room_members m
          WHERE m.room_id = r.id
        ) < r.max_participants
    )
  );

-- ----------------------------------------------------------------------------
-- 4. Democratic Vote-to-Kick Tables & Anonymous View
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kick_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.study_rooms(id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  initiator_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'passed', 'expired', 'dismissed')),
  active_member_count integer NOT NULL CHECK (active_member_count >= 2),
  yes_count integer NOT NULL DEFAULT 1 CHECK (yes_count >= 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_kick_votes_room_open
  ON public.kick_votes (room_id, expires_at DESC)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_kick_votes_rate_limit
  ON public.kick_votes (room_id, initiator_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_kick_votes_target_user_id
  ON public.kick_votes (target_user_id);

CREATE INDEX IF NOT EXISTS idx_kick_votes_initiator_user_id
  ON public.kick_votes (initiator_user_id);

ALTER TABLE public.kick_votes ENABLE ROW LEVEL SECURITY;

-- Clients never read raw `kick_votes` directly (prevents exposing `initiator_user_id`)
REVOKE ALL ON public.kick_votes FROM PUBLIC, anon, authenticated;

-- Sanitized anonymous view for active room members (omits `initiator_user_id`)
CREATE OR REPLACE VIEW public.room_kick_votes_public
WITH (security_barrier = true) AS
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

CREATE TABLE IF NOT EXISTS public.kick_vote_ballots (
  vote_id uuid NOT NULL REFERENCES public.kick_votes(id) ON DELETE CASCADE,
  voter_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  choice text NOT NULL CHECK (choice IN ('yes', 'no')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (vote_id, voter_user_id)
);

CREATE INDEX IF NOT EXISTS idx_kick_vote_ballots_voter_user_id
  ON public.kick_vote_ballots (voter_user_id);

ALTER TABLE public.kick_vote_ballots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.kick_vote_ballots FROM PUBLIC, anon;
GRANT SELECT ON public.kick_vote_ballots TO authenticated;

DROP POLICY IF EXISTS "kick_vote_ballots_select_own" ON public.kick_vote_ballots;
CREATE POLICY "kick_vote_ballots_select_own"
  ON public.kick_vote_ballots
  FOR SELECT
  TO authenticated
  USING (voter_user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 5. Atomic Niche Matchmaking RPC (Service-Role Only)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.matchmake_niche_room(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_niche public.study_niche;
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

  -- 1. If already in an active study room, return it idempotently
  SELECT m.room_id
  INTO v_existing_room_id
  FROM public.study_room_members m
  JOIN public.study_rooms r ON r.id = m.room_id
  WHERE m.user_id = p_user_id
    AND r.status = 'active'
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

  -- 2. Join an active public room in the same niche with < 6 members (not banned)
  SELECT r.id
  INTO v_open_room_id
  FROM public.study_rooms r
  WHERE r.status = 'active'
    AND r.is_private = false
    AND r.study_niche = v_niche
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
      updated_at = timezone('utc', now());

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
      updated_at = timezone('utc', now())
  WHERE status = 'waiting'
    AND updated_at < timezone('utc', now()) - interval '10 minutes';

  -- Enqueue current user
  INSERT INTO public.matchmaking_queue (user_id, study_niche, status, matched_room_id, enqueued_at)
  VALUES (p_user_id, v_niche, 'waiting', NULL, timezone('utc', now()))
  ON CONFLICT (user_id) DO UPDATE SET
    study_niche = EXCLUDED.study_niche,
    status = 'waiting',
    matched_room_id = NULL,
    enqueued_at = CASE
      WHEN public.matchmaking_queue.status = 'waiting' THEN public.matchmaking_queue.enqueued_at
      ELSE timezone('utc', now())
    END,
    updated_at = timezone('utc', now());

  -- Collect up to 6 waiting users in the exact same study_niche
  SELECT array_agg(q.user_id ORDER BY q.enqueued_at ASC)
  INTO v_waiting_ids
  FROM (
    SELECT mq.user_id, mq.enqueued_at
    FROM public.matchmaking_queue mq
    WHERE mq.study_niche = v_niche
      AND mq.status = 'waiting'
    ORDER BY mq.enqueued_at ASC
    LIMIT 6
  ) AS q;

  v_waiting_count := COALESCE(array_length(v_waiting_ids, 1), 0);

  -- Group 5 to 6 active waiting users into a new study room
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
        updated_at = timezone('utc', now())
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

-- Helper RPC to leave a room cleanly and close empty matchmaking rooms
CREATE OR REPLACE FUNCTION public.leave_study_room(p_user_id uuid, p_room_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_remaining integer;
BEGIN
  DELETE FROM public.study_room_members
  WHERE room_id = p_room_id AND user_id = p_user_id;

  UPDATE public.matchmaking_queue
  SET status = 'cancelled',
      matched_room_id = NULL,
      updated_at = timezone('utc', now())
  WHERE user_id = p_user_id
    AND matched_room_id = p_room_id;

  SELECT count(*) INTO v_remaining
  FROM public.study_room_members
  WHERE room_id = p_room_id;

  IF v_remaining = 0 THEN
    UPDATE public.study_rooms
    SET status = 'ended',
        updated_at = timezone('utc', now())
    WHERE id = p_room_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.leave_study_room(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leave_study_room(uuid, uuid) TO service_role;
