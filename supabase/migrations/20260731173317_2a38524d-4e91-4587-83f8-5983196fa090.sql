DROP POLICY IF EXISTS task_files_read ON storage.objects;
CREATE POLICY task_files_read ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'task-files');

DROP POLICY IF EXISTS task_files_insert ON storage.objects;
CREATE POLICY task_files_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'task-files' AND owner = auth.uid());

DROP POLICY IF EXISTS task_files_delete ON storage.objects;
CREATE POLICY task_files_delete ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'task-files'
  AND (owner = auth.uid() OR public.has_any_role(auth.uid(), ARRAY['MD'::app_role,'HR'::app_role]))
);