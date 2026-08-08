
DO $$ BEGIN
  CREATE TYPE public.roster_leave_status AS ENUM ('PENDING','APPROVED','REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.duty_roster
  ADD COLUMN IF NOT EXISTS status public.roster_leave_status NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.employees(id),
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_note text;

-- Employees may edit their own submission while it is not yet approved.
DROP POLICY IF EXISTS "own roster update while not approved" ON public.duty_roster;
CREATE POLICY "own roster update while not approved"
ON public.duty_roster FOR UPDATE TO authenticated
USING (employee_id = public.employee_id_of_user(auth.uid()) AND status <> 'APPROVED')
WITH CHECK (employee_id = public.employee_id_of_user(auth.uid()) AND status <> 'APPROVED');

-- Reporting managers (and HR/MD) may review their direct reports' submissions.
DROP POLICY IF EXISTS "managers review reports roster" ON public.duty_roster;
CREATE POLICY "managers review reports roster"
ON public.duty_roster FOR UPDATE TO authenticated
USING (
  public.has_role(auth.uid(), 'MD') OR public.has_role(auth.uid(), 'HR')
  OR EXISTS (
    SELECT 1 FROM public.employees e
     WHERE e.id = duty_roster.employee_id
       AND e.reporting_manager_id = public.employee_id_of_user(auth.uid())
  )
)
WITH CHECK (
  public.has_role(auth.uid(), 'MD') OR public.has_role(auth.uid(), 'HR')
  OR EXISTS (
    SELECT 1 FROM public.employees e
     WHERE e.id = duty_roster.employee_id
       AND e.reporting_manager_id = public.employee_id_of_user(auth.uid())
  )
);

CREATE OR REPLACE FUNCTION public.roster_pending_for(p_employee uuid, p_month date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_role text;
  v_pref text;
  v_month_start date := date_trunc('month', p_month)::date;
  v_month_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_weeks date[];
  v_week_count int;
  v_total int := 0;
  v_missing int := 0;
  v_leaves boolean := false;
  v_leave_status text := null;
  v_needs_leaves boolean := false;
  v_approvals int := 0;
  v_deadline timestamptz;
  v_period public.roster_periods;
  r record;
  w date;
  v_covered int;
BEGIN
  IF p_employee IS NULL THEN RETURN NULL; END IF;

  SELECT intended_role, off_preference INTO v_role, v_pref
    FROM public.employees WHERE id = p_employee;

  SELECT array_agg(DISTINCT wk ORDER BY wk) INTO v_weeks
    FROM (
      SELECT date_trunc('week', d)::date AS wk
        FROM generate_series(v_month_start::timestamp, v_month_end::timestamp, interval '1 day') d
    ) s
   WHERE wk >= v_month_start;
  v_week_count := coalesce(array_length(v_weeks, 1), 0);

  FOR r IN
    SELECT id FROM public.employees
     WHERE reporting_manager_id = p_employee AND is_deleted = false AND status = 'ACTIVE'
  LOOP
    v_total := v_total + 1;

    IF EXISTS (
      SELECT 1 FROM public.shift_assignments sa
       WHERE sa.employee_id = r.id AND sa.period_type = 'MONTH'
         AND sa.period_start <= v_month_end AND sa.period_end >= v_month_start
    ) THEN
      CONTINUE;
    END IF;

    v_covered := 0;
    IF v_weeks IS NOT NULL THEN
      FOREACH w IN ARRAY v_weeks LOOP
        IF EXISTS (
          SELECT 1 FROM public.shift_assignments sa
           WHERE sa.employee_id = r.id
             AND sa.period_start <= (w + 6)
             AND sa.period_end >= w
        ) THEN
          v_covered := v_covered + 1;
        END IF;
      END LOOP;
    END IF;

    IF v_covered < v_week_count THEN
      v_missing := v_missing + 1;
    END IF;
  END LOOP;

  v_needs_leaves := (v_pref = 'MONTHLY_LEAVE');

  SELECT dr.status::text INTO v_leave_status
    FROM public.duty_roster dr
   WHERE dr.employee_id = p_employee AND dr.month = v_month_start
   LIMIT 1;
  v_leaves := v_leave_status IS NOT NULL AND v_leave_status <> 'REJECTED';

  SELECT count(*) INTO v_approvals
    FROM public.duty_roster dr
    JOIN public.employees e ON e.id = dr.employee_id
   WHERE e.reporting_manager_id = p_employee
     AND e.is_deleted = false AND e.status = 'ACTIVE'
     AND dr.month = v_month_start
     AND dr.status = 'PENDING';

  v_period := public.get_or_create_roster_period(v_month_start);
  v_deadline := CASE v_role
    WHEN 'LEADER' THEN v_period.leader_deadline
    WHEN 'MANAGER' THEN v_period.manager_deadline
    WHEN 'SUPERVISOR' THEN v_period.supervisor_deadline
    ELSE NULL END;

  RETURN jsonb_build_object(
    'month', v_month_start,
    'role', v_role,
    'off_preference', v_pref,
    'total_reports', v_total,
    'missing_reports', v_missing,
    'weeks_in_month', v_week_count,
    'needs_leaves', v_needs_leaves,
    'leaves_submitted', v_leaves,
    'leave_status', v_leave_status,
    'pending_leave_approvals', v_approvals,
    'assign_deadline', v_deadline,
    'individual_deadline', v_period.individual_deadline,
    'grace_hours', v_period.grace_hours
  );
END;
$fn$;
