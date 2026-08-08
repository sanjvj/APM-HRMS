
-- =============================================================
-- Security fixes: RLS, storage, function search_path, EXECUTE grants
-- =============================================================

-- 1) SUPA_function_search_path_mutable: pin search_path for 4 functions
ALTER FUNCTION public.check_kra_goal_weight_sum() SET search_path = public;
ALTER FUNCTION public.fn_annual_tier(numeric) SET search_path = public;
ALTER FUNCTION public.fn_quarter_start(integer, smallint) SET search_path = public;
ALTER FUNCTION public.tier_of(public.app_role) SET search_path = public;

-- 2) SUPA_anon_security_definer_function_executable:
--    Revoke EXECUTE from anon (and PUBLIC) on every SECURITY DEFINER function in public.
--    Authenticated + service_role retain access.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef = true
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon',
                   r.proname, r.args);
  END LOOP;
END $$;

-- 3) SUPA_rls_policy_always_true: perf_audit_log INSERT was WITH CHECK (true).
--    Require the caller to log as themselves.
DROP POLICY IF EXISTS "audit insert any authenticated" ON public.perf_audit_log;
CREATE POLICY "audit insert as self"
  ON public.perf_audit_log
  FOR INSERT
  TO authenticated
  WITH CHECK (actor_user_id = auth.uid());

-- 4) kra_revision_requests_world_readable: restrict SELECT
DROP POLICY IF EXISTS "kra_rev read for authenticated" ON public.kra_revision_requests;
CREATE POLICY "kra_rev read scoped"
  ON public.kra_revision_requests
  FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role])
    OR employee_id = public.employee_id_of_user(auth.uid())
    OR requested_by = auth.uid()
    OR public.manages_employee_recursive(auth.uid(), employee_id)
  );

-- 5) salary_advances_anon_role_policies: rebind to authenticated
DROP POLICY IF EXISTS "advances: MD and HR full access" ON public.salary_advances;
CREATE POLICY "advances: MD and HR full access"
  ON public.salary_advances
  FOR ALL
  TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['MD'::app_role, 'HR'::app_role]));

DROP POLICY IF EXISTS "advances: employee reads own or as nominee" ON public.salary_advances;
CREATE POLICY "advances: employee reads own or as nominee"
  ON public.salary_advances
  FOR SELECT
  TO authenticated
  USING (employee_id = current_employee_id() OR attester_employee_id = current_employee_id());

DROP POLICY IF EXISTS "advances: employee submits own" ON public.salary_advances;
CREATE POLICY "advances: employee submits own"
  ON public.salary_advances
  FOR INSERT
  TO authenticated
  WITH CHECK (employee_id = current_employee_id());

DROP POLICY IF EXISTS "advances: nominee decides while pending_nominee" ON public.salary_advances;
CREATE POLICY "advances: nominee decides while pending_nominee"
  ON public.salary_advances
  FOR UPDATE
  TO authenticated
  USING (attester_employee_id = current_employee_id() AND status = 'pending_nominee'::advance_status)
  WITH CHECK (attester_employee_id = current_employee_id()
              AND status = ANY (ARRAY['pending_hr'::advance_status, 'rejected'::advance_status]));

DROP POLICY IF EXISTS "advances: requester cancels while pending_nominee" ON public.salary_advances;
CREATE POLICY "advances: requester cancels while pending_nominee"
  ON public.salary_advances
  FOR UPDATE
  TO authenticated
  USING (employee_id = current_employee_id() AND status = 'pending_nominee'::advance_status)
  WITH CHECK (employee_id = current_employee_id() AND status = 'rejected'::advance_status);

-- 6) handbook_storage_no_employee_read: allow authenticated employees to read
--    files attached to a PUBLISHED handbook version.
CREATE POLICY "handbook employees read published"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'handbook'
    AND EXISTS (
      SELECT 1 FROM public.handbook_versions v
      WHERE v.status = 'PUBLISHED'
        AND (v.storage_path = storage.objects.name OR v.html_path = storage.objects.name)
    )
  );
