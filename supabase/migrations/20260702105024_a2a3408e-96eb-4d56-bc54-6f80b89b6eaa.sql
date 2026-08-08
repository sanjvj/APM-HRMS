
-- =============================================================
-- 6-TIER RLS REWRITE
-- =============================================================

-- Helper: employee id linked to a user
CREATE OR REPLACE FUNCTION public.employee_id_of_user(_user uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT id FROM public.employees
   WHERE (user_id = _user OR code_login_user_id = _user) AND is_deleted = false
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_direct_reports(_user uuid)
RETURNS TABLE(employee_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT e.id FROM public.employees e
   WHERE e.reporting_manager_id = public.employee_id_of_user(_user)
     AND e.is_deleted = false;
$$;

CREATE OR REPLACE FUNCTION public.get_subtree(_user uuid)
RETURNS TABLE(employee_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT sub.employee_id
    FROM public.get_all_subordinates(public.employee_id_of_user(_user)) sub;
$$;

CREATE OR REPLACE FUNCTION public.is_my_report(_user uuid, _emp uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees
     WHERE id = _emp AND reporting_manager_id = public.employee_id_of_user(_user)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_in_my_subtree(_user uuid, _emp uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.manages_employee_recursive(_user, _emp);
$$;

-- ==================== EMPLOYEES ====================
DROP POLICY IF EXISTS "admin write employees" ON public.employees;
DROP POLICY IF EXISTS "exec read all employees" ON public.employees;
DROP POLICY IF EXISTS "mgr read employee" ON public.employees;
DROP POLICY IF EXISTS "self read employee" ON public.employees;

CREATE POLICY "md all employees" ON public.employees FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'MD'))
  WITH CHECK (public.has_role(auth.uid(),'MD'));

CREATE POLICY "hr read employees" ON public.employees FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'HR'));

CREATE POLICY "hr update employees" ON public.employees FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'HR'))
  WITH CHECK (public.has_role(auth.uid(),'HR'));

CREATE POLICY "leader manager read employees" ON public.employees FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['LEADER'::app_role,'MANAGER'::app_role])
    AND (id IN (SELECT employee_id FROM public.get_subtree(auth.uid()))
         OR id = public.employee_id_of_user(auth.uid()))
  );

CREATE POLICY "supervisor read employees" ON public.employees FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(),'SUPERVISOR')
    AND (id IN (SELECT employee_id FROM public.get_direct_reports(auth.uid()))
         OR id = public.employee_id_of_user(auth.uid()))
  );

CREATE POLICY "self read employee" ON public.employees FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR code_login_user_id = auth.uid());

-- HR non-sensitive write guard
CREATE OR REPLACE FUNCTION public.guard_hr_employee_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  is_hr_only boolean;
BEGIN
  -- MD always allowed; skip if actor is MD.
  IF public.has_role(auth.uid(),'MD') THEN RETURN NEW; END IF;
  SELECT public.has_role(auth.uid(),'HR')
     AND NOT public.has_any_role(auth.uid(),
       ARRAY['MD'::app_role,'LEADER'::app_role,'MANAGER'::app_role,'SUPERVISOR'::app_role])
  INTO is_hr_only;

  IF is_hr_only THEN
    -- Reject changes to any column outside the allow-list.
    IF NEW.first_name IS DISTINCT FROM OLD.first_name
       OR NEW.last_name IS DISTINCT FROM OLD.last_name
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.phone IS DISTINCT FROM OLD.phone
       OR NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth
       OR NEW.date_of_joining IS DISTINCT FROM OLD.date_of_joining
       OR NEW.ctc_paise IS DISTINCT FROM OLD.ctc_paise
       OR NEW.reporting_manager_id IS DISTINCT FROM OLD.reporting_manager_id
       OR NEW.employment_type IS DISTINCT FROM OLD.employment_type
       OR NEW.intended_role IS DISTINCT FROM OLD.intended_role
       OR NEW.pin_encrypted IS DISTINCT FROM OLD.pin_encrypted
       OR NEW.login_password_encrypted IS DISTINCT FROM OLD.login_password_encrypted
       OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'HR may only edit designation, department, location, and lifecycle_stage/status'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_hr_employee_write ON public.employees;
CREATE TRIGGER trg_guard_hr_employee_write BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.guard_hr_employee_write();

-- ==================== ATTENDANCE_LOGS ====================
DROP POLICY IF EXISTS "admin write attendance" ON public.attendance_logs;
DROP POLICY IF EXISTS "exec read attendance" ON public.attendance_logs;
DROP POLICY IF EXISTS "mgr read attendance" ON public.attendance_logs;
DROP POLICY IF EXISTS "self read attendance" ON public.attendance_logs;

CREATE POLICY "md all attendance" ON public.attendance_logs FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'MD')) WITH CHECK (public.has_role(auth.uid(),'MD'));
CREATE POLICY "hr read attendance" ON public.attendance_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'HR'));
CREATE POLICY "leader manager read attendance" ON public.attendance_logs FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['LEADER'::app_role,'MANAGER'::app_role])
    AND employee_id IN (SELECT employee_id FROM public.get_subtree(auth.uid()))
  );
CREATE POLICY "supervisor read attendance" ON public.attendance_logs FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(),'SUPERVISOR')
    AND employee_id IN (SELECT employee_id FROM public.get_direct_reports(auth.uid()))
  );
CREATE POLICY "self read attendance" ON public.attendance_logs FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "self write attendance" ON public.attendance_logs FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

-- ==================== LEAVE_REQUESTS ====================
DROP POLICY IF EXISTS "admin all leave" ON public.leave_requests;
DROP POLICY IF EXISTS "exec read leave" ON public.leave_requests;
DROP POLICY IF EXISTS "mgr read leave" ON public.leave_requests;
DROP POLICY IF EXISTS "mgr update leave" ON public.leave_requests;
DROP POLICY IF EXISTS "self insert leave" ON public.leave_requests;
DROP POLICY IF EXISTS "self read leave requests" ON public.leave_requests;
DROP POLICY IF EXISTS "self update pending leave requests" ON public.leave_requests;

CREATE POLICY "md all leave" ON public.leave_requests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'MD')) WITH CHECK (public.has_role(auth.uid(),'MD'));
CREATE POLICY "hr read leave" ON public.leave_requests FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'HR'));
CREATE POLICY "self read leave" ON public.leave_requests FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "self insert leave" ON public.leave_requests FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "self update pending leave" ON public.leave_requests FOR UPDATE TO authenticated
  USING (employee_id = public.current_employee_id() AND status = 'PENDING'::request_status)
  WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "approver read leave" ON public.leave_requests FOR SELECT TO authenticated
  USING (public.is_my_report(auth.uid(), employee_id));
CREATE POLICY "approver update leave" ON public.leave_requests FOR UPDATE TO authenticated
  USING (public.is_my_report(auth.uid(), employee_id))
  WITH CHECK (public.is_my_report(auth.uid(), employee_id));

-- HR notification on leave approval/rejection
CREATE OR REPLACE FUNCTION public.notify_hr_on_leave_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE hr_user uuid; emp_name text;
BEGIN
  IF TG_OP='UPDATE' AND NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('APPROVED'::request_status,'REJECTED'::request_status) THEN
    SELECT trim(concat_ws(' ', first_name, last_name)) INTO emp_name
      FROM public.employees WHERE id = NEW.employee_id;
    FOR hr_user IN SELECT user_id FROM public.user_roles WHERE role='HR'::app_role LOOP
      INSERT INTO public.notifications(recipient_user_id, category, title, body, link)
      VALUES (hr_user, 'LEAVE',
        'Leave ' || NEW.status::text || ': ' || COALESCE(emp_name,'employee'),
        COALESCE(NEW.leave_type::text,'') || ' ' || NEW.start_date::text || ' → ' || NEW.end_date::text,
        '/leaves');
    END LOOP;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_hr_leave ON public.leave_requests;
CREATE TRIGGER trg_notify_hr_leave AFTER UPDATE ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_hr_on_leave_decision();

-- ==================== PAYROLL_RECORDS ====================
DROP POLICY IF EXISTS "admin write payroll" ON public.payroll_records;
DROP POLICY IF EXISTS "exec read payroll" ON public.payroll_records;
DROP POLICY IF EXISTS "self read payroll" ON public.payroll_records;

CREATE POLICY "md all payroll" ON public.payroll_records FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'MD')) WITH CHECK (public.has_role(auth.uid(),'MD'));
CREATE POLICY "hr all payroll" ON public.payroll_records FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'HR')) WITH CHECK (public.has_role(auth.uid(),'HR'));
CREATE POLICY "leader manager read payroll" ON public.payroll_records FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['LEADER'::app_role,'MANAGER'::app_role])
    AND employee_id IN (SELECT employee_id FROM public.get_subtree(auth.uid()))
  );
CREATE POLICY "self read payroll" ON public.payroll_records FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());

-- ==================== PERF_REVIEWS ====================
DROP POLICY IF EXISTS "perf_reviews_all" ON public.perf_reviews;
DROP POLICY IF EXISTS "perf_reviews_self_read" ON public.perf_reviews;
DROP POLICY IF EXISTS "perf_reviews_reviewer" ON public.perf_reviews;

CREATE POLICY "md all perf" ON public.perf_reviews FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'MD')) WITH CHECK (public.has_role(auth.uid(),'MD'));
CREATE POLICY "hr read perf" ON public.perf_reviews FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'HR'));
CREATE POLICY "self read perf" ON public.perf_reviews FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "reviewer read perf" ON public.perf_reviews FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
       WHERE e.id = perf_reviews.employee_id
         AND e.user_id IS NOT NULL
         AND public.can_review(auth.uid(), e.user_id)
    )
  );
CREATE POLICY "reviewer write perf" ON public.perf_reviews FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
       WHERE e.id = perf_reviews.employee_id
         AND e.user_id IS NOT NULL
         AND public.can_review(auth.uid(), e.user_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.employees e
       WHERE e.id = perf_reviews.employee_id
         AND e.user_id IS NOT NULL
         AND public.can_review(auth.uid(), e.user_id)
    )
  );

-- ==================== DISCIPLINARY_LOGS ====================
DROP POLICY IF EXISTS "admin write disc" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "exec read disc" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "mgr read disc" ON public.disciplinary_logs;
DROP POLICY IF EXISTS "self read disciplinary" ON public.disciplinary_logs;

CREATE POLICY "md all disc" ON public.disciplinary_logs FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'MD')) WITH CHECK (public.has_role(auth.uid(),'MD'));
CREATE POLICY "hr all disc" ON public.disciplinary_logs FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'HR')) WITH CHECK (public.has_role(auth.uid(),'HR'));
CREATE POLICY "leader manager read disc" ON public.disciplinary_logs FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['LEADER'::app_role,'MANAGER'::app_role])
    AND employee_id IN (SELECT employee_id FROM public.get_subtree(auth.uid()))
  );
CREATE POLICY "leader manager insert disc" ON public.disciplinary_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(auth.uid(), ARRAY['LEADER'::app_role,'MANAGER'::app_role])
    AND employee_id IN (SELECT employee_id FROM public.get_subtree(auth.uid()))
  );
CREATE POLICY "supervisor insert L1 disc" ON public.disciplinary_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(),'SUPERVISOR')
    AND severity = 'VERBAL'::disciplinary_severity
    AND public.is_my_report(auth.uid(), employee_id)
  );
-- Supervisors do NOT get a read policy → cannot see L2+ cases.

-- ==================== EXIT_REQUESTS ====================
DROP POLICY IF EXISTS "exit_req_admin_all" ON public.exit_requests;
DROP POLICY IF EXISTS "exit_req_mgr_read" ON public.exit_requests;
DROP POLICY IF EXISTS "exit_req_self_insert" ON public.exit_requests;
DROP POLICY IF EXISTS "exit_req_self_read" ON public.exit_requests;
DROP POLICY IF EXISTS "exit_req_self_update_draft" ON public.exit_requests;

CREATE POLICY "md all exit" ON public.exit_requests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'MD')) WITH CHECK (public.has_role(auth.uid(),'MD'));
CREATE POLICY "hr all exit" ON public.exit_requests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'HR')) WITH CHECK (public.has_role(auth.uid(),'HR'));
CREATE POLICY "self read exit" ON public.exit_requests FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "self insert exit" ON public.exit_requests FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "self update draft exit" ON public.exit_requests FOR UPDATE TO authenticated
  USING (employee_id = public.current_employee_id() AND status = 'DRAFT'::exit_status)
  WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "manager read exit" ON public.exit_requests FOR SELECT TO authenticated
  USING (public.is_my_report(auth.uid(), employee_id));
CREATE POLICY "manager approve exit" ON public.exit_requests FOR UPDATE TO authenticated
  USING (public.is_my_report(auth.uid(), employee_id) AND status = 'PENDING_MANAGER'::exit_status)
  WITH CHECK (public.is_my_report(auth.uid(), employee_id));

-- Gate ordering: prevent skipping stages via direct UPDATE
CREATE OR REPLACE FUNCTION public.guard_exit_status_transition()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    -- MD may override any transition.
    IF public.has_role(auth.uid(),'MD') THEN RETURN NEW; END IF;
    -- Manager: only PENDING_MANAGER → PENDING_HR (or REJECTED).
    IF public.is_my_report(auth.uid(), NEW.employee_id) THEN
      IF OLD.status = 'PENDING_MANAGER'::exit_status
         AND NEW.status NOT IN ('PENDING_HR'::exit_status,'REJECTED'::exit_status) THEN
        RAISE EXCEPTION 'Manager can only move PENDING_MANAGER → PENDING_HR or REJECTED';
      END IF;
    END IF;
    -- HR: only when status was PENDING_HR or later HR-owned stages.
    IF public.has_role(auth.uid(),'HR')
       AND OLD.status = 'PENDING_MANAGER'::exit_status THEN
      RAISE EXCEPTION 'HR cannot bypass manager approval on exit request';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_exit_status_transition ON public.exit_requests;
CREATE TRIGGER trg_guard_exit_status_transition BEFORE UPDATE ON public.exit_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_exit_status_transition();
