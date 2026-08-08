
CREATE POLICY "referral resumes upload" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'referral-resumes');

CREATE POLICY "referral resumes read own or elevated" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'referral-resumes' AND (
    public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN','VIEW_ONLY_EXEC']::app_role[])
    OR owner = auth.uid()
  )
);

CREATE POLICY "referral resumes admin manage" ON storage.objects
FOR ALL TO authenticated
USING (bucket_id = 'referral-resumes' AND public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
WITH CHECK (bucket_id = 'referral-resumes' AND public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
