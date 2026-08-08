
-- 1. New columns on onboarding_videos
ALTER TABLE public.onboarding_videos
  ADD COLUMN IF NOT EXISTS storage_path text,
  ADD COLUMN IF NOT EXISTS content_summary text,
  ADD COLUMN IF NOT EXISTS summary_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS min_watch_ratio numeric NOT NULL DEFAULT 0.95,
  ADD COLUMN IF NOT EXISTS duration_seconds numeric;

ALTER TABLE public.onboarding_videos
  ALTER COLUMN video_url DROP NOT NULL;

-- 2. New column on progress
ALTER TABLE public.onboarding_video_progress
  ADD COLUMN IF NOT EXISTS watched_seconds numeric NOT NULL DEFAULT 0;

-- 3. Storage RLS for onboarding-videos bucket
DO $$
BEGIN
  -- Drop old policies if re-running
  DROP POLICY IF EXISTS "onb videos admin write" ON storage.objects;
  DROP POLICY IF EXISTS "onb videos admin update" ON storage.objects;
  DROP POLICY IF EXISTS "onb videos admin delete" ON storage.objects;
  DROP POLICY IF EXISTS "onb videos authed read" ON storage.objects;
END $$;

CREATE POLICY "onb videos admin write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'onboarding-videos'
    AND has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role])
  );

CREATE POLICY "onb videos admin update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'onboarding-videos'
    AND has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role])
  );

CREATE POLICY "onb videos admin delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'onboarding-videos'
    AND has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role])
  );

CREATE POLICY "onb videos authed read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'onboarding-videos');
