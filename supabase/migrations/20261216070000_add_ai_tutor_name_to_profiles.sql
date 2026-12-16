ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ai_tutor_name text NOT NULL DEFAULT 'Anti-Gravity';
