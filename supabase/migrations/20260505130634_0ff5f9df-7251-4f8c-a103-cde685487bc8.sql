
DO $$ BEGIN
  CREATE TYPE public.advance_status AS ENUM (
    'REQUESTED','ATTESTER_APPROVED','ADMIN_APPROVED','REJECTED','ACTIVE','RECOVERED','FALLBACK_TO_ATTESTER','CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.welfare_source AS ENUM ('LATE','SHORT_WORK','DISCIPLINARY','ABSCOND_FORFEIT','OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.employee_payroll_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  pf_enabled boolean NOT NULL DEFAULT true,
  esi_enabled boolean NOT NULL DEFAULT true,
  payroll_locked boolean NOT NULL DEFAULT false,
  lock_reason text,
  abscond boolean NOT NULL DEFAULT false,
  abscond_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
DROP TRIGGER IF EXISTS trg_eps_updated ON public.employee_payroll_settings;
CREATE TRIGGER trg_eps_updated BEFORE UPDATE ON public.employee_payroll_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.employee_payroll_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin all eps" ON public.employee_payroll_settings;
CREATE POLICY "admin all eps" ON public.employee_payroll_settings FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
DROP POLICY IF EXISTS "exec read eps" ON public.employee_payroll_settings;
CREATE POLICY "exec read eps" ON public.employee_payroll_settings FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
DROP POLICY IF EXISTS "self read eps" ON public.employee_payroll_settings;
CREATE POLICY "self read eps" ON public.employee_payroll_settings FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
DROP POLICY IF EXISTS "mgr read eps" ON public.employee_payroll_settings;
CREATE POLICY "mgr read eps" ON public.employee_payroll_settings FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

CREATE TABLE IF NOT EXISTS public.salary_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reason text NOT NULL,
  attester_employee_id uuid REFERENCES public.employees(id),
  recovery_months integer NOT NULL DEFAULT 3 CHECK (recovery_months > 0),
  per_month_paise bigint NOT NULL DEFAULT 0,
  recovered_paise bigint NOT NULL DEFAULT 0,
  fallback_to_attester boolean NOT NULL DEFAULT true,
  status public.advance_status NOT NULL DEFAULT 'REQUESTED',
  attester_approved_at timestamptz,
  admin_approved_by uuid,
  admin_approved_at timestamptz,
  rejected_reason text,
  disbursed_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
DROP TRIGGER IF EXISTS trg_advances_updated ON public.salary_advances;
CREATE TRIGGER trg_advances_updated BEFORE UPDATE ON public.salary_advances
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX IF NOT EXISTS idx_advances_employee ON public.salary_advances(employee_id);
CREATE INDEX IF NOT EXISTS idx_advances_attester ON public.salary_advances(attester_employee_id);
CREATE INDEX IF NOT EXISTS idx_advances_status ON public.salary_advances(status);
ALTER TABLE public.salary_advances ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin all advances" ON public.salary_advances;
CREATE POLICY "admin all advances" ON public.salary_advances FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
DROP POLICY IF EXISTS "exec read advances" ON public.salary_advances;
CREATE POLICY "exec read advances" ON public.salary_advances FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
DROP POLICY IF EXISTS "self read advances" ON public.salary_advances;
CREATE POLICY "self read advances" ON public.salary_advances FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR attester_employee_id = public.current_employee_id());
DROP POLICY IF EXISTS "mgr read advances" ON public.salary_advances;
CREATE POLICY "mgr read advances" ON public.salary_advances FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));
DROP POLICY IF EXISTS "self insert advances" ON public.salary_advances;
CREATE POLICY "self insert advances" ON public.salary_advances FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());
DROP POLICY IF EXISTS "attester update advances" ON public.salary_advances;
CREATE POLICY "attester update advances" ON public.salary_advances FOR UPDATE TO authenticated
  USING (attester_employee_id = public.current_employee_id())
  WITH CHECK (attester_employee_id = public.current_employee_id());

CREATE TABLE IF NOT EXISTS public.advance_recoveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advance_id uuid NOT NULL REFERENCES public.salary_advances(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  payroll_record_id uuid REFERENCES public.payroll_records(id) ON DELETE SET NULL,
  period_year integer NOT NULL,
  period_month integer NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  amount_paise bigint NOT NULL,
  recovered_from text NOT NULL DEFAULT 'EMPLOYEE',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_adv_rec_employee_period ON public.advance_recoveries(employee_id, period_year, period_month);
CREATE INDEX IF NOT EXISTS idx_adv_rec_advance ON public.advance_recoveries(advance_id);
ALTER TABLE public.advance_recoveries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin all adv rec" ON public.advance_recoveries;
CREATE POLICY "admin all adv rec" ON public.advance_recoveries FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
DROP POLICY IF EXISTS "exec read adv rec" ON public.advance_recoveries;
CREATE POLICY "exec read adv rec" ON public.advance_recoveries FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
DROP POLICY IF EXISTS "self read adv rec" ON public.advance_recoveries;
CREATE POLICY "self read adv rec" ON public.advance_recoveries FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
DROP POLICY IF EXISTS "mgr read adv rec" ON public.advance_recoveries;
CREATE POLICY "mgr read adv rec" ON public.advance_recoveries FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

CREATE TABLE IF NOT EXISTS public.welfare_fund_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  source public.welfare_source NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  period_year integer NOT NULL,
  period_month integer NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  reference_id uuid,
  reference_table text,
  notes text,
  payroll_record_id uuid REFERENCES public.payroll_records(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_welfare_period ON public.welfare_fund_entries(period_year, period_month);
CREATE INDEX IF NOT EXISTS idx_welfare_employee ON public.welfare_fund_entries(employee_id);
ALTER TABLE public.welfare_fund_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin all welfare" ON public.welfare_fund_entries;
CREATE POLICY "admin all welfare" ON public.welfare_fund_entries FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));
DROP POLICY IF EXISTS "exec read welfare" ON public.welfare_fund_entries;
CREATE POLICY "exec read welfare" ON public.welfare_fund_entries FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));
DROP POLICY IF EXISTS "self read welfare" ON public.welfare_fund_entries;
CREATE POLICY "self read welfare" ON public.welfare_fund_entries FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());
DROP POLICY IF EXISTS "mgr read welfare" ON public.welfare_fund_entries;
CREATE POLICY "mgr read welfare" ON public.welfare_fund_entries FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

INSERT INTO public.system_config (scope, key, value, is_active)
SELECT 'GLOBAL', k, v, true FROM (VALUES
  ('payroll.daily_rate_divisor', to_jsonb(26)),
  ('payroll.l2_memo_fine_paise', to_jsonb(50000)),
  ('payroll.short_work_penalty_paise', to_jsonb(10000)),
  ('advance.default_recovery_months', to_jsonb(3)),
  ('advance.max_amount_paise', to_jsonb(5000000))
) AS t(k, v)
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_config sc WHERE sc.scope='GLOBAL' AND sc.key=t.k
);
