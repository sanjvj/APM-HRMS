
DO $$ BEGIN
  CREATE TYPE public.bonus_cycle_status AS ENUM ('UPCOMING','ACTIVE','LOCKED','PAST');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.bonus_eligibility_status AS ENUM ('NOT_ELIGIBLE','IN_PROGRESS','ELIGIBLE','MAX_ELIGIBLE','COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.bonus_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  diwali_date date NOT NULL,
  cycle_start date NOT NULL,
  cycle_end date NOT NULL,
  status public.bonus_cycle_status NOT NULL DEFAULT 'UPCOMING',
  locked_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(cycle_start, cycle_end)
);
GRANT SELECT ON public.bonus_cycles TO authenticated;
GRANT ALL ON public.bonus_cycles TO service_role;
ALTER TABLE public.bonus_cycles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bonus_cycles_read_auth" ON public.bonus_cycles FOR SELECT TO authenticated USING (true);
CREATE POLICY "bonus_cycles_admin_write" ON public.bonus_cycles FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE TRIGGER trg_bonus_cycles_updated BEFORE UPDATE ON public.bonus_cycles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.bonus_calculations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES public.bonus_cycles(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  approved_working_days int NOT NULL DEFAULT 0,
  extra_working_days int NOT NULL DEFAULT 0,
  monthly_salary_paise bigint NOT NULL DEFAULT 0,
  monthly_bonus_value_paise bigint NOT NULL DEFAULT 0,
  eligible_months numeric(4,1) NOT NULL DEFAULT 0,
  final_bonus_paise bigint NOT NULL DEFAULT 0,
  status public.bonus_eligibility_status NOT NULL DEFAULT 'NOT_ELIGIBLE',
  confirmed boolean NOT NULL DEFAULT false,
  dirty boolean NOT NULL DEFAULT true,
  recalculated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(cycle_id, employee_id)
);
GRANT SELECT ON public.bonus_calculations TO authenticated;
GRANT ALL ON public.bonus_calculations TO service_role;
ALTER TABLE public.bonus_calculations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bonus_calc_read_own" ON public.bonus_calculations FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
    OR employee_id = public.current_employee_id()
    OR public.manages_employee_recursive(auth.uid(), employee_id)
  );
CREATE TRIGGER trg_bonus_calc_updated BEFORE UPDATE ON public.bonus_calculations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.bonus_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES public.bonus_cycles(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  amount_paise bigint NOT NULL,
  released_at timestamptz NOT NULL DEFAULT now(),
  released_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.bonus_payouts TO authenticated;
GRANT ALL ON public.bonus_payouts TO service_role;
ALTER TABLE public.bonus_payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bonus_payouts_read" ON public.bonus_payouts FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
    OR employee_id = public.current_employee_id()
  );

CREATE TABLE IF NOT EXISTS public.payroll_additional_wages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  period_year int NOT NULL,
  period_month int NOT NULL,
  extra_days int NOT NULL DEFAULT 0,
  daily_wage_paise bigint NOT NULL DEFAULT 0,
  amount_paise bigint NOT NULL DEFAULT 0,
  payroll_record_id uuid REFERENCES public.payroll_records(id) ON DELETE SET NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(employee_id, period_year, period_month)
);
GRANT SELECT ON public.payroll_additional_wages TO authenticated;
GRANT ALL ON public.payroll_additional_wages TO service_role;
ALTER TABLE public.payroll_additional_wages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "paw_read" ON public.payroll_additional_wages FOR SELECT TO authenticated
  USING (
    public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[])
    OR employee_id = public.current_employee_id()
    OR public.manages_employee_recursive(auth.uid(), employee_id)
  );
CREATE TRIGGER trg_paw_updated BEFORE UPDATE ON public.payroll_additional_wages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.weekoff_work_requests
  ADD COLUMN IF NOT EXISTS payroll_processed_at timestamptz;

CREATE TABLE IF NOT EXISTS public.payroll_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor uuid,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  reason text,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payroll_audit_log TO authenticated;
GRANT ALL ON public.payroll_audit_log TO service_role;
ALTER TABLE public.payroll_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pal_admin_read" ON public.payroll_audit_log FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notifications_own_read" ON public.notifications FOR SELECT TO authenticated
  USING (recipient_user_id = auth.uid());
CREATE POLICY "notifications_own_update" ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_user_id = auth.uid()) WITH CHECK (recipient_user_id = auth.uid());
CREATE INDEX IF NOT EXISTS idx_notif_recipient_unread ON public.notifications(recipient_user_id, read_at);

CREATE OR REPLACE FUNCTION public.fn_daily_wage_paise(_monthly bigint)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT CASE WHEN _monthly IS NULL OR _monthly<=0 THEN 0 ELSE (floor(_monthly::numeric/30))::bigint END;
$$;

CREATE OR REPLACE FUNCTION public.fn_eligible_months(_approved_days int)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT round( (LEAST(GREATEST(COALESCE(_approved_days,0),0), 300)::numeric / 26)::numeric, 1);
$$;

CREATE OR REPLACE FUNCTION public.fn_bonus_paise(_monthly bigint, _approved_days int, _confirmed boolean)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT CASE
    WHEN NOT COALESCE(_confirmed,false) THEN 0
    WHEN COALESCE(_approved_days,0) < 160 THEN 0
    WHEN COALESCE(_monthly,0) <= 0 THEN 0
    ELSE LEAST(
      _monthly,
      (floor( (public.fn_eligible_months(_approved_days) * (_monthly::numeric / 12))::numeric ))::bigint
    )
  END;
$$;

CREATE OR REPLACE VIEW public.v_monthly_attendance_counters AS
WITH base AS (
  SELECT a.employee_id,
         EXTRACT(YEAR FROM a.log_date)::int AS y,
         EXTRACT(MONTH FROM a.log_date)::int AS m,
         COUNT(*) FILTER (WHERE a.status IN ('PRESENT','HALF_DAY'))::int AS present_days
  FROM public.attendance_logs a
  GROUP BY 1,2,3
),
xtra AS (
  SELECT w.employee_id,
         EXTRACT(YEAR FROM w.work_date)::int AS y,
         EXTRACT(MONTH FROM w.work_date)::int AS m,
         COUNT(*)::int AS extra_days
  FROM public.weekoff_work_requests w
  WHERE w.status = 'APPROVED'
  GROUP BY 1,2,3
)
SELECT COALESCE(b.employee_id, x.employee_id) AS employee_id,
       COALESCE(b.y, x.y) AS year,
       COALESCE(b.m, x.m) AS month,
       LEAST(GREATEST(COALESCE(b.present_days,0) - COALESCE(x.extra_days,0),0), 26) AS approved_working_days,
       COALESCE(x.extra_days,0) AS extra_working_days
FROM base b
FULL OUTER JOIN xtra x
  ON x.employee_id=b.employee_id AND x.y=b.y AND x.m=b.m;

GRANT SELECT ON public.v_monthly_attendance_counters TO authenticated, service_role;

INSERT INTO public.system_config(scope, scope_id, key, value)
VALUES
  ('GLOBAL', NULL, 'payroll.outlet.standard_days', '30'::jsonb),
  ('GLOBAL', NULL, 'payroll.outlet.required_working_days', '26'::jsonb),
  ('GLOBAL', NULL, 'payroll.outlet.paid_weekoffs', '4'::jsonb),
  ('GLOBAL', NULL, 'payroll.outlet.bonus_min_days', '160'::jsonb),
  ('GLOBAL', NULL, 'payroll.outlet.bonus_max_days', '300'::jsonb),
  ('GLOBAL', NULL, 'payroll.outlet.bonus_divisor', '12'::jsonb),
  ('GLOBAL', NULL, 'payroll.outlet.bonus_rounding', '"HALF_UP_1DP"'::jsonb),
  ('GLOBAL', NULL, 'payroll.outlet.auto_recalc', 'true'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO public.bonus_cycles(name, diwali_date, cycle_start, cycle_end, status)
SELECT 'Diwali 2026', DATE '2026-11-08', DATE '2025-10-20', DATE '2026-11-08', 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM public.bonus_cycles WHERE status='ACTIVE');
