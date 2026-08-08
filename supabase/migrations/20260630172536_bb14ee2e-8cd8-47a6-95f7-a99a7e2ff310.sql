
-- 1. face_attendance_logs: restrict authenticated insert to self
DROP POLICY IF EXISTS "face_attendance_logs authenticated insert" ON public.face_attendance_logs;
CREATE POLICY "face_attendance_logs self insert"
  ON public.face_attendance_logs
  FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

-- 2. face_descriptors: restrict SELECT to self/manager/admin
DROP POLICY IF EXISTS "face_descriptors select authenticated" ON public.face_descriptors;
CREATE POLICY "face_descriptors select scoped"
  ON public.face_descriptors
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.manages_employee(auth.uid(), employee_id)
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role, 'VIEW_ONLY_EXEC'::app_role])
  );

-- 3. face-photos storage SELECT: restrict to self folder / manager / admin
DROP POLICY IF EXISTS "face-photos read authenticated" ON storage.objects;
CREATE POLICY "face-photos read scoped"
  ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'face-photos'
    AND (
      (storage.foldername(name))[1] = (public.current_employee_id())::text
      OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role, 'VIEW_ONLY_EXEC'::app_role])
      OR EXISTS (
        SELECT 1 FROM public.employees e
        WHERE e.id::text = (storage.foldername(name))[1]
          AND public.manages_employee(auth.uid(), e.id)
      )
    )
  );

-- 4. face-snapshots storage INSERT: folder-scoped to self
DROP POLICY IF EXISTS "face-snapshots authenticated insert" ON storage.objects;
CREATE POLICY "face-snapshots self insert"
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'face-snapshots'
    AND (storage.foldername(name))[1] = (public.current_employee_id())::text
  );

-- 5. leaderboard_scores: scope read to self/manager/admin
DROP POLICY IF EXISTS "auth read lboard" ON public.leaderboard_scores;
CREATE POLICY "leaderboard_scores select scoped"
  ON public.leaderboard_scores
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.manages_employee(auth.uid(), employee_id)
    OR public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role, 'FULL_ADMIN'::app_role, 'VIEW_ONLY_EXEC'::app_role])
  );

-- 6. Revoke anon/PUBLIC execute on internal SECURITY DEFINER helpers
REVOKE EXECUTE ON FUNCTION public.current_employee_id() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_any_role(uuid, app_role[]) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.apply_observation_status() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_employee_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_any_role(uuid, app_role[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated, service_role;
