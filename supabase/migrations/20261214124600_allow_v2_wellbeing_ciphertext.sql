-- Allow both legacy v1: and HKDF-SHA-256 v2: AES-256-GCM ciphertext formats
ALTER TABLE public.wellbeing_logs
  DROP CONSTRAINT IF EXISTS wellbeing_logs_encrypted_format;

ALTER TABLE public.wellbeing_logs
  ADD CONSTRAINT wellbeing_logs_encrypted_format CHECK (
    encrypted_reflection IS NULL
    OR encrypted_reflection LIKE 'v1:%'
    OR encrypted_reflection LIKE 'v2:%'
  );
