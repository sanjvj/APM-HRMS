
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS employee_segment public.employee_segment NOT NULL DEFAULT 'OPERATIONS',
  ADD COLUMN IF NOT EXISTS policy_type public.policy_type NOT NULL DEFAULT 'OUTLET',
  ADD COLUMN IF NOT EXISTS religion public.religion,
  ADD COLUMN IF NOT EXISTS probation_end_date date;

ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS secondary_approver_id uuid REFERENCES public.employees(id),
  ADD COLUMN IF NOT EXISTS secondary_approved_at timestamptz;

ALTER TABLE public.attendance_fine_state
  ADD COLUMN IF NOT EXISTS lwi_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lwi_fine_paise bigint NOT NULL DEFAULT 0;

-- public_holidays
CREATE TABLE IF NOT EXISTS public.public_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date date NOT NULL,
  name text NOT NULL,
  applies_to public.holiday_scope NOT NULL DEFAULT 'ALL',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  UNIQUE (holiday_date, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_holidays TO authenticated;
GRANT ALL ON public.public_holidays TO service_role;
ALTER TABLE public.public_holidays ENABLE ROW LEVEL SECURITY;
CREATE POLICY "authed read holidays" ON public.public_holidays FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage holidays" ON public.public_holidays FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE TRIGGER trg_holidays_updated BEFORE UPDATE ON public.public_holidays
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- festival_catalog
CREATE TABLE IF NOT EXISTS public.festival_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  religion public.religion NOT NULL,
  festival_date date NOT NULL,
  year integer GENERATED ALWAYS AS (EXTRACT(YEAR FROM festival_date)::int) STORED,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  UNIQUE (name, religion, festival_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.festival_catalog TO authenticated;
GRANT ALL ON public.festival_catalog TO service_role;
ALTER TABLE public.festival_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "authed read festivals" ON public.festival_catalog FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage festivals" ON public.festival_catalog FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE TRIGGER trg_festivals_updated BEFORE UPDATE ON public.festival_catalog
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- credit_27_ledger
CREATE TABLE IF NOT EXISTS public.credit_27_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  earned_for_year integer NOT NULL,
  earned_for_month integer NOT NULL CHECK (earned_for_month BETWEEN 1 AND 12),
  expires_at date NOT NULL,
  used_at timestamptz,
  used_request_id uuid REFERENCES public.leave_requests(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, earned_for_year, earned_for_month)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.credit_27_ledger TO authenticated;
GRANT ALL ON public.credit_27_ledger TO service_role;
ALTER TABLE public.credit_27_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "self read credit27" ON public.credit_27_ledger FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read credit27" ON public.credit_27_ledger FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "admin all credit27" ON public.credit_27_ledger FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE TRIGGER trg_credit27_updated BEFORE UPDATE ON public.credit_27_ledger
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- permission_requests
CREATE TABLE IF NOT EXISTS public.permission_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  request_date date NOT NULL,
  exit_time time NOT NULL,
  hours numeric(4,2) NOT NULL,
  planned_comp_date date,
  reason text,
  status public.request_status NOT NULL DEFAULT 'PENDING',
  approver_id uuid REFERENCES public.employees(id),
  approver_comment text,
  approved_at timestamptz,
  auto_converted boolean NOT NULL DEFAULT false,
  compensated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.permission_requests TO authenticated;
GRANT ALL ON public.permission_requests TO service_role;
ALTER TABLE public.permission_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "self rw permission" ON public.permission_requests FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id())
  WITH CHECK (employee_id = public.current_employee_id());
CREATE POLICY "mgr read permission" ON public.permission_requests FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "mgr update permission" ON public.permission_requests FOR UPDATE TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id))
  WITH CHECK (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "admin all permission" ON public.permission_requests FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE TRIGGER trg_permission_updated BEFORE UPDATE ON public.permission_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- late_fine_state
CREATE TABLE IF NOT EXISTS public.late_fine_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  period_year integer NOT NULL,
  period_month integer NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  current_step integer NOT NULL DEFAULT 0,
  current_fine_paise bigint NOT NULL DEFAULT 0,
  last_late_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, period_year, period_month)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.late_fine_state TO authenticated;
GRANT ALL ON public.late_fine_state TO service_role;
ALTER TABLE public.late_fine_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "self read latefine" ON public.late_fine_state FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
CREATE POLICY "mgr read latefine" ON public.late_fine_state FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
CREATE POLICY "admin all latefine" ON public.late_fine_state FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN','FULL_ADMIN']::app_role[]));
CREATE TRIGGER trg_latefine_updated BEFORE UPDATE ON public.late_fine_state
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- helpers
CREATE OR REPLACE FUNCTION public.worked_days_in_month(_emp uuid, _year int, _month int)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COUNT(*)::int FROM public.attendance_logs
  WHERE employee_id = _emp
    AND EXTRACT(YEAR FROM log_date) = _year
    AND EXTRACT(MONTH FROM log_date) = _month
    AND status IN ('PRESENT','HALF_DAY');
$$;

CREATE OR REPLACE FUNCTION public.weekoff_balance(_emp uuid, _year int, _month int)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH worked AS (
    SELECT COUNT(*)::int AS d FROM public.attendance_logs
    WHERE employee_id = _emp
      AND EXTRACT(YEAR FROM log_date) = _year
      AND EXTRACT(MONTH FROM log_date) = _month
      AND status IN ('PRESENT','HALF_DAY')
  ),
  used AS (
    SELECT COALESCE(SUM(days),0)::int AS u FROM public.leave_requests
    WHERE employee_id = _emp
      AND leave_type = 'WEEK_OFF'
      AND status IN ('PENDING','APPROVED')
      AND EXTRACT(YEAR FROM start_date) = _year
      AND EXTRACT(MONTH FROM start_date) = _month
  )
  SELECT LEAST(4, GREATEST(0, (SELECT d FROM worked)/6)) - (SELECT u FROM used);
$$;

CREATE OR REPLACE FUNCTION public.has_credit_27(_emp uuid, _target_year int, _target_month int)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.credit_27_ledger
    WHERE employee_id = _emp
      AND used_at IS NULL
      AND expires_at >= make_date(_target_year, _target_month, 1)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_in_probation(_emp uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT probation_end_date >= CURRENT_DATE FROM public.employees WHERE id = _emp),
    false
  );
$$;

GRANT EXECUTE ON FUNCTION public.worked_days_in_month(uuid,int,int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.weekoff_balance(uuid,int,int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_credit_27(uuid,int,int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_in_probation(uuid) TO authenticated;
