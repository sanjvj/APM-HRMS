DROP POLICY IF EXISTS "onb docs self insert" ON storage.objects;
DROP POLICY IF EXISTS "onb docs self read" ON storage.objects;
DROP POLICY IF EXISTS "onb docs self update" ON storage.objects;
DROP POLICY IF EXISTS "onb docs self delete" ON storage.objects;

CREATE POLICY "onb docs auth insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'onboarding-docs' AND auth.uid() IS NOT NULL);

CREATE POLICY "onb docs auth read"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'onboarding-docs' AND (
  (storage.foldername(name))[1] = auth.uid()::text
  OR has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role])
));

CREATE POLICY "onb docs auth update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'onboarding-docs' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'onboarding-docs' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "onb docs auth delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'onboarding-docs' AND (storage.foldername(name))[1] = auth.uid()::text);