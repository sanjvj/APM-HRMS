-- 1. Add columns
ALTER TABLE public.onboarding_videos
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'ta',
  ADD COLUMN IF NOT EXISTS topic_key uuid NOT NULL DEFAULT gen_random_uuid();

-- 2. Allowed values
ALTER TABLE public.onboarding_videos
  DROP CONSTRAINT IF EXISTS onboarding_videos_language_check;
ALTER TABLE public.onboarding_videos
  ADD CONSTRAINT onboarding_videos_language_check
  CHECK (language IN ('ta','hi'));

-- 3. Backfill: existing rows are Tamil (already covered by default), and each
-- one becomes its own topic so the unique index below holds.
UPDATE public.onboarding_videos
   SET topic_key = COALESCE(topic_key, gen_random_uuid()),
       language = COALESCE(language, 'ta');

-- 4. One active row per (topic, language)
CREATE UNIQUE INDEX IF NOT EXISTS onboarding_videos_topic_lang_active_uidx
  ON public.onboarding_videos (topic_key, language)
  WHERE is_active = true;