DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'off_preference') THEN
    CREATE TYPE public.off_preference AS ENUM ('WEEKLY_OFF', 'MONTHLY_LEAVE');
  END IF;
END $$;

ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS off_preference public.off_preference;

CREATE OR REPLACE FUNCTION public.roster_pending_for(p_employee uuid, p_month date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  v_needs_leaves boolean := false;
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
  SELECT EXISTS (
    SELECT 1 FROM public.duty_roster dr WHERE dr.employee_id = p_employee AND dr.month = v_month_start
  ) INTO v_leaves;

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
    'assign_deadline', v_deadline,
    'individual_deadline', v_period.individual_deadline,
    'grace_hours', v_period.grace_hours
  );
END;
$function$;