
-- =========================================================
-- RECURSIVE HIERARCHY HELPERS
-- =========================================================

-- Returns all employee IDs under a given manager_employee_id, multi-level.
-- Includes a cycle guard and a hard depth cap of 20 to prevent runaway recursion.
CREATE OR REPLACE FUNCTION public.get_all_subordinates(_manager_employee_id UUID)
RETURNS TABLE (employee_id UUID, depth INTEGER)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE tree AS (
    SELECT e.id AS employee_id, 1 AS depth, ARRAY[e.id] AS path
    FROM public.employees e
    WHERE e.reporting_manager_id = _manager_employee_id
      AND e.is_deleted = false

    UNION ALL

    SELECT e.id, t.depth + 1, t.path || e.id
    FROM public.employees e
    JOIN tree t ON e.reporting_manager_id = t.employee_id
    WHERE e.is_deleted = false
      AND t.depth < 20            -- hard cap
      AND NOT (e.id = ANY(t.path)) -- cycle guard
  )
  SELECT employee_id, depth FROM tree;
$$;

-- Boolean check used by RLS policies.
-- Returns true if the signed-in user (mapped via employees.user_id) manages
-- the given employee at any depth in the reporting tree.
CREATE OR REPLACE FUNCTION public.manages_employee_recursive(_manager_user UUID, _employee_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH mgr AS (
    SELECT id FROM public.employees WHERE user_id = _manager_user LIMIT 1
  )
  SELECT EXISTS (
    SELECT 1
    FROM mgr
    JOIN public.get_all_subordinates(mgr.id) sub ON sub.employee_id = _employee_id
  );
$$;

-- Lock down EXECUTE: only RLS / triggers (which run as the owner) need these.
REVOKE EXECUTE ON FUNCTION public.get_all_subordinates(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.manages_employee_recursive(UUID, UUID) FROM PUBLIC, anon, authenticated;

-- =========================================================
-- REPLACE SINGLE-LEVEL POLICIES WITH RECURSIVE ONES
-- =========================================================

-- EMPLOYEES
DROP POLICY IF EXISTS "manager read team" ON public.employees;
CREATE POLICY "manager read team" ON public.employees FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), id));

-- EMPLOYEE_SHIFTS
DROP POLICY IF EXISTS "mgr read empshift" ON public.employee_shifts;
CREATE POLICY "mgr read empshift" ON public.employee_shifts FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

-- ATTENDANCE_LOGS
DROP POLICY IF EXISTS "mgr read attendance" ON public.attendance_logs;
CREATE POLICY "mgr read attendance" ON public.attendance_logs FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

-- LEAVE_BALANCES
DROP POLICY IF EXISTS "mgr read lb" ON public.leave_balances;
CREATE POLICY "mgr read lb" ON public.leave_balances FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

-- LEAVE_REQUESTS  (read + update/approve)
DROP POLICY IF EXISTS "mgr read leave" ON public.leave_requests;
CREATE POLICY "mgr read leave" ON public.leave_requests FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

DROP POLICY IF EXISTS "mgr update leave" ON public.leave_requests;
CREATE POLICY "mgr update leave" ON public.leave_requests FOR UPDATE TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id))
  WITH CHECK (public.manages_employee_recursive(auth.uid(), employee_id));

-- DISCIPLINARY_LOGS
DROP POLICY IF EXISTS "mgr read disc" ON public.disciplinary_logs;
CREATE POLICY "mgr read disc" ON public.disciplinary_logs FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

-- APPRAISALS  (read + update)
DROP POLICY IF EXISTS "mgr read appr" ON public.appraisals;
CREATE POLICY "mgr read appr" ON public.appraisals FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

DROP POLICY IF EXISTS "mgr update appr" ON public.appraisals;
CREATE POLICY "mgr update appr" ON public.appraisals FOR UPDATE TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id))
  WITH CHECK (public.manages_employee_recursive(auth.uid(), employee_id));

-- BONUSES
DROP POLICY IF EXISTS "mgr read bonus" ON public.bonuses;
CREATE POLICY "mgr read bonus" ON public.bonuses FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

-- =========================================================
-- KEEP single-level helper alive for any non-RLS callers.
-- (We do NOT drop manages_employee — leaving it available means existing
-- code paths that explicitly want direct-report scope still work.)
-- =========================================================
