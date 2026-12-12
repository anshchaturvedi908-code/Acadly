-- ============================================================================
-- Migration 0001: Profiles, Public View, Auth Triggers, & Strict RLS
-- ============================================================================
-- Privacy & Supabase Security Checklist guarantees:
--   1. `public.profiles` stores NO email, phone, or auth metadata.
--   2. `public.profiles` enforces owner-only RLS using `(select auth.uid()) = id`.
--   3. `private.fetch_public_profiles()` lives in a non-exposed schema, checks
--      `(select auth.uid()) IS NOT NULL`, and exposes ONLY non-PII columns.
--   4. `public.public_profiles` uses `security_invoker = true` and
--      `security_barrier = true`, granting SELECT only to `authenticated`.
--   5. Anonymous (`anon`) access to profiles and public_profiles is revoked.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Non-exposed schema for internal SECURITY DEFINER helpers
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

-- 1. Study Niche enum
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'study_niche' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.study_niche AS ENUM (
      'Engineering',
      'Medical',
      'UPSC',
      'Coding',
      'Finance',
      'Law',
      'Other'
    );
  END IF;
END
$$;

-- 2. Shared updated_at trigger function (hardened search_path)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- 3. Profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  study_niche public.study_niche,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT profiles_display_name_length CHECK (
    display_name IS NULL OR char_length(btrim(display_name)) BETWEEN 2 AND 50
  ),
  CONSTRAINT profiles_avatar_url_https CHECK (
    avatar_url IS NULL OR avatar_url ~* '^https://[^\s]+$'
  )
);

COMMENT ON TABLE public.profiles IS
  'Private user profile table. Strictly owner-only via RLS; never store email or phone here.';

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Enable RLS & lock down direct table privileges
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.profiles FROM PUBLIC;
REVOKE ALL ON public.profiles FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- Explicitly disallow direct DELETE from client; deletion cascades from auth.users
DROP POLICY IF EXISTS "profiles_delete_none" ON public.profiles;
CREATE POLICY "profiles_delete_none"
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING (false);

-- 5. Non-exposed helper + security_invoker Public Profiles View
CREATE OR REPLACE FUNCTION private.fetch_public_profiles()
RETURNS TABLE (
  id uuid,
  display_name text,
  study_niche public.study_niche,
  avatar_url text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (select auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required to view public_profiles'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.display_name,
    p.study_niche,
    p.avatar_url
  FROM public.profiles AS p
  WHERE p.display_name IS NOT NULL
    AND p.study_niche IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.fetch_public_profiles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.fetch_public_profiles() TO authenticated;

CREATE OR REPLACE VIEW public.public_profiles
WITH (security_invoker = true, security_barrier = true) AS
SELECT
  id,
  display_name,
  study_niche,
  avatar_url
FROM private.fetch_public_profiles();

COMMENT ON VIEW public.public_profiles IS
  'Client-safe security_invoker view exposing ONLY id, display_name, study_niche, and avatar_url to authenticated users.';

REVOKE ALL ON public.public_profiles FROM PUBLIC;
REVOKE ALL ON public.public_profiles FROM anon;
GRANT SELECT ON public.public_profiles TO authenticated;

-- 6. Safe Auth -> Profile provisioning trigger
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

  v_raw_avatar := NEW.raw_user_meta_data ->> 'avatar_url';
  IF v_raw_avatar IS NOT NULL AND v_raw_avatar ~* '^https://[^\s]+$' THEN
    v_avatar_url := v_raw_avatar;
  END IF;

  INSERT INTO public.profiles (id, display_name, study_niche, avatar_url)
  VALUES (NEW.id, v_display_name, v_niche, v_avatar_url)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 7. Avatar Storage Bucket & RLS (user-scoped path: <uid>/<filename>)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "avatars_select_authenticated" ON storage.objects;
CREATE POLICY "avatars_select_authenticated"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_insert_own_folder" ON storage.objects;
CREATE POLICY "avatars_insert_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "avatars_update_own_folder" ON storage.objects;
CREATE POLICY "avatars_update_own_folder"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "avatars_delete_own_folder" ON storage.objects;
CREATE POLICY "avatars_delete_own_folder"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );
