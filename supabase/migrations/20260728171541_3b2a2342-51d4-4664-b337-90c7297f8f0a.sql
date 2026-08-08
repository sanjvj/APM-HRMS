CREATE TABLE public.roster_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month date NOT NULL UNIQUE,
  leader_deadline timestamptz NOT NULL,
  manager_deadline timestamptz NOT NULL,
  supervisor_deadline timestamptz NOT NULL,
  individual_deadline timestamptz NOT NULL,
  grace_hours integer NOT NULL DEFAULT 6,
  settled_levels text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.roster_periods TO authenticated;
GRANT ALL ON public.roster_periods TO service_role;

ALTER TABLE public.roster_periods ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Roster periods readable by signed-in users"
ON public.roster_periods FOR SELECT TO authenticated USING (true);

CREATE TABLE public.points_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  period_month date NOT NULL,
  delta integer NOT NULL,
  reason text NOT NULL,
  source text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, period_month, source)
);

CREATE INDEX points_ledger_employee_idx ON public.points_ledger (employee_id, period_month);

GRANT SELECT ON public.points_ledger TO authenticated;
GRANT ALL ON public.points_ledger TO service_role;

ALTER TABLE public.points_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Employees read their own points"
ON public.points_ledger FOR SELECT TO authenticated
USING (
  employee_id = public.current_employee_id()
  OR public.has_role(auth.uid(), 'MD'::app_role)
  OR public.has_role(auth.uid(), 'HR'::app_role)
);

CREATE TRIGGER update_roster_periods_updated_at
BEFORE UPDATE ON public.roster_periods
FOR EACH ROW EXECUTE FUNCTION public._touch_updated_at();

CREATE OR REPLACE FUNCTION public.get_or_create_roster_period(p_month date)
RETURNS public.roster_periods
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m date := date_trunc('month', p_month)::date;
  prev_last date := (m - interval '1 day')::date;
  prev_first date := date_trunc('month', m - interval '1 day')::date;
  cur_last date := (date_trunc('month', m) + interval '1 month - 1 day')::date;
  cfg jsonb;
  hh int;
  tz text := 'Asia/Kolkata';
  rec public.roster_periods;
BEGIN
  SELECT * INTO rec FROM public.roster_periods WHERE month = m;
  IF FOUND THEN RETURN rec; END IF;

  SELECT value::jsonb INTO cfg FROM public.system_config
   WHERE scope = 'GLOBAL' AND key = 'roster.deadlines' LIMIT 1;
  cfg := coalesce(cfg, '{}'::jsonb);
  hh := coalesce((cfg->>'hour')::int, 18);

  INSERT INTO public.roster_periods (month, leader_deadline, manager_deadline, supervisor_deadline, individual_deadline, grace_hours)
  VALUES (
    m,
    ((prev_first + (least(coalesce((cfg->>'leader_day')::int, 25), extract(day from prev_last)::int) - 1)) + make_interval(hours => hh)) AT TIME ZONE tz,
    ((prev_first + (least(coalesce((cfg->>'manager_day')::int, 27), extract(day from prev_last)::int) - 1)) + make_interval(hours => hh)) AT TIME ZONE tz,
    ((prev_first + (least(coalesce((cfg->>'supervisor_day')::int, 29), extract(day from prev_last)::int) - 1)) + make_interval(hours => hh)) AT TIME ZONE tz,
    ((m + (least(coalesce((cfg->>'individual_day')::int, 3), extract(day from cur_last)::int) - 1)) + make_interval(hours => hh)) AT TIME ZONE tz,
    coalesce((cfg->>'grace_hours')::int, 6)
  )
  ON CONFLICT (month) DO NOTHING;

  SELECT * INTO rec FROM public.roster_periods WHERE month = m;
  RETURN rec;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_or_create_roster_period(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_roster_period(date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.roster_pending_for(p_employee uuid, p_month date)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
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
  v_assigned int;
BEGIN
  IF p_employee IS NULL THEN RETURN NULL; END IF;

  SELECT intended_role INTO v_role FROM public.employees WHERE id = p_employee;

  SELECT array_agg(DISTINCT date_trunc('week', d)::date) INTO v_weeks
    FROM generate_series(v_month_start::timestamp, v_month_end::timestamp, interval '1 day') d;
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
    SELECT count(DISTINCT sa.period_start) INTO v_assigned
      FROM public.shift_assignments sa
     WHERE sa.employee_id = r.id AND sa.period_type = 'WEEK' AND sa.period_start = ANY(v_weeks);
    IF v_assigned < v_week_count THEN
      v_missing := v_missing + 1;
    END IF;
  END LOOP;

  v_needs_leaves := v_role IN ('SUPERVISOR', 'IC');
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
$$;

REVOKE EXECUTE ON FUNCTION public.roster_pending_for(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.roster_pending_for(uuid, date) TO authenticated, service_role;