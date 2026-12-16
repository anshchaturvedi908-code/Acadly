-- ============================================================================
-- Migration: Configure Public `avatars` Storage Bucket & Strict Owner Write RLS
-- ============================================================================
-- Preserves `public.profiles.avatar_url`, `public_profile_cards`, and
-- `public_profiles` sync triggers unchanged while ensuring:
--   1. `avatars` bucket exists with `public = true`, 5 MB size cap, and strict
--      image MIME types (`image/jpeg`, `image/png`, `image/webp`).
--   2. `SELECT` on `storage.objects` (`bucket_id = 'avatars'`) is readable by
--      `public` / `authenticated` so peer avatar URLs render cleanly without
--      signed-URL expiry.
--   3. `INSERT`, `UPDATE`, and `DELETE` remain strictly scoped to the owning
--      authenticated user's `<uid>/` folder via
--      `(storage.foldername(name))[1] = (select auth.uid())::text`.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "avatars_select_own_folder" ON storage.objects;
DROP POLICY IF EXISTS "avatars_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "avatars_select_public" ON storage.objects;
CREATE POLICY "avatars_select_public"
  ON storage.objects
  FOR SELECT
  TO public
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
