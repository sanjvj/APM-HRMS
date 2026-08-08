-- =====================================================================
-- Statutory Compliance Module (ESI & PF)
-- =====================================================================

-- 1) Extend employee_payroll_settings with full statutory fields
ALTER TABLE public.employee_payroll_settings
  ADD COLUMN IF NOT EXISTS esi_number text,
  ADD COLUMN IF NOT EXISTS esi_registration_date date,
  ADD COLUMN IF NOT EXISTS esi_eligibility_override boolean,
  ADD COLUMN IF NOT EXISTS esi_employee_pct numeric(5,3),
  ADD COLUMN IF NOT EXISTS esi_employer_pct numeric(5,3),
  ADD COLUMN IF NOT EXISTS esi_auto_calc boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS esi_effective_from date,
  ADD COLUMN IF NOT EXISTS esi_effective_to date,
  ADD COLUMN IF NOT EXISTS esi_remarks text,
  ADD COLUMN IF NOT EXISTS pf_number text,
  ADD COLUMN IF NOT EXISTS uan_number text,
  ADD COLUMN IF NOT EXISTS pf_joining_date date,
  ADD COLUMN IF NOT EXISTS pf_employee_pct numeric(5,3),
  ADD COLUMN IF NOT EXISTS pf_employer_pct numeric(5,3),
  ADD COLUMN IF NOT EXISTS vpf_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS vpf_pct numeric(5,3),
  ADD COLUMN IF NOT EXISTS pension_applicable boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pf_auto_calc boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pf_effective_from date,
  ADD COLUMN IF NOT EXISTS pf_remarks text;

-- 2) statutory_config_versions
CREATE TABLE IF NOT EXISTS public.statutory_config_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme text NOT NULL CHECK (scheme IN ('ESI','PF')),
  version integer NOT NULL,
  effective_from date NOT NULL,
  effective_to date,
  is_active boolean NOT NULL DEFAULT false,
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scheme, version)
);
CREATE INDEX IF NOT EXISTS idx_scv_scheme_from ON public.statutory_config_versions (scheme, effective_from);
CREATE INDEX IF NOT EXISTS idx_scv_active ON public.statutory_config_versions (scheme, is_active);

GRANT SELECT ON public.statutory_config_versions TO authenticated;
GRANT ALL ON public.statutory_config_versions TO service_role;
ALTER TABLE public.statutory_config_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "auth read scv"
  ON public.statutory_config_versions FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "admin write scv"
  ON public.statutory_config_versions FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE TRIGGER trg_scv_updated BEFORE UPDATE ON public.statutory_config_versions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3) statutory_compliance_history
CREATE TABLE IF NOT EXISTS public.statutory_compliance_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  scheme text NOT NULL CHECK (scheme IN ('ESI','PF','BOTH')),
  field text NOT NULL,
  old_value jsonb,
  new_value jsonb,
  reason text,
  effective_date date,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text
);
CREATE INDEX IF NOT EXISTS idx_sch_emp_time ON public.statutory_compliance_history (employee_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_sch_scheme ON public.statutory_compliance_history (scheme);

GRANT SELECT, INSERT ON public.statutory_compliance_history TO authenticated;
GRANT ALL ON public.statutory_compliance_history TO service_role;
ALTER TABLE public.statutory_compliance_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin all sch"
  ON public.statutory_compliance_history FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE POLICY "exec read sch"
  ON public.statutory_compliance_history FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));

CREATE POLICY "self read sch"
  ON public.statutory_compliance_history FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());

CREATE POLICY "mgr read sch"
  ON public.statutory_compliance_history FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

-- 4) statutory_ledger
CREATE TABLE IF NOT EXISTS public.statutory_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  payroll_record_id uuid REFERENCES public.payroll_records(id) ON DELETE SET NULL,
  period_year integer NOT NULL,
  period_month integer NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  scheme text NOT NULL CHECK (scheme IN ('ESI','PF')),
  wage_base_paise bigint NOT NULL DEFAULT 0,
  employee_paise bigint NOT NULL DEFAULT 0,
  employer_paise bigint NOT NULL DEFAULT 0,
  vpf_paise bigint NOT NULL DEFAULT 0,
  pension_paise bigint NOT NULL DEFAULT 0,
  config_version_id uuid REFERENCES public.statutory_config_versions(id),
  computed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, period_year, period_month, scheme)
);
CREATE INDEX IF NOT EXISTS idx_sl_period ON public.statutory_ledger (period_year, period_month);
CREATE INDEX IF NOT EXISTS idx_sl_scheme_period ON public.statutory_ledger (scheme, period_year, period_month);
CREATE INDEX IF NOT EXISTS idx_sl_emp ON public.statutory_ledger (employee_id);

GRANT SELECT ON public.statutory_ledger TO authenticated;
GRANT ALL ON public.statutory_ledger TO service_role;
ALTER TABLE public.statutory_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin all sl"
  ON public.statutory_ledger FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role]));

CREATE POLICY "exec read sl"
  ON public.statutory_ledger FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['SUPER_ADMIN'::app_role,'FULL_ADMIN'::app_role,'VIEW_ONLY_EXEC'::app_role]));

CREATE POLICY "self read sl"
  ON public.statutory_ledger FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());

CREATE POLICY "mgr read sl"
  ON public.statutory_ledger FOR SELECT TO authenticated
  USING (public.manages_employee_recursive(auth.uid(), employee_id));

-- 5) History trigger on employee_payroll_settings
CREATE OR REPLACE FUNCTION public.log_statutory_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  -- ESI toggle + core fields
  IF OLD.esi_enabled IS DISTINCT FROM NEW.esi_enabled THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'ESI', 'esi_enabled', to_jsonb(OLD.esi_enabled), to_jsonb(NEW.esi_enabled), actor);
  END IF;
  IF OLD.esi_number IS DISTINCT FROM NEW.esi_number THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'ESI', 'esi_number', to_jsonb(OLD.esi_number), to_jsonb(NEW.esi_number), actor);
  END IF;
  IF OLD.esi_employee_pct IS DISTINCT FROM NEW.esi_employee_pct THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'ESI', 'esi_employee_pct', to_jsonb(OLD.esi_employee_pct), to_jsonb(NEW.esi_employee_pct), actor);
  END IF;
  IF OLD.esi_employer_pct IS DISTINCT FROM NEW.esi_employer_pct THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'ESI', 'esi_employer_pct', to_jsonb(OLD.esi_employer_pct), to_jsonb(NEW.esi_employer_pct), actor);
  END IF;

  -- PF toggle + core fields
  IF OLD.pf_enabled IS DISTINCT FROM NEW.pf_enabled THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'PF', 'pf_enabled', to_jsonb(OLD.pf_enabled), to_jsonb(NEW.pf_enabled), actor);
  END IF;
  IF OLD.pf_number IS DISTINCT FROM NEW.pf_number THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'PF', 'pf_number', to_jsonb(OLD.pf_number), to_jsonb(NEW.pf_number), actor);
  END IF;
  IF OLD.uan_number IS DISTINCT FROM NEW.uan_number THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'PF', 'uan_number', to_jsonb(OLD.uan_number), to_jsonb(NEW.uan_number), actor);
  END IF;
  IF OLD.pf_employee_pct IS DISTINCT FROM NEW.pf_employee_pct THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'PF', 'pf_employee_pct', to_jsonb(OLD.pf_employee_pct), to_jsonb(NEW.pf_employee_pct), actor);
  END IF;
  IF OLD.pf_employer_pct IS DISTINCT FROM NEW.pf_employer_pct THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'PF', 'pf_employer_pct', to_jsonb(OLD.pf_employer_pct), to_jsonb(NEW.pf_employer_pct), actor);
  END IF;
  IF OLD.vpf_enabled IS DISTINCT FROM NEW.vpf_enabled THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'PF', 'vpf_enabled', to_jsonb(OLD.vpf_enabled), to_jsonb(NEW.vpf_enabled), actor);
  END IF;
  IF OLD.vpf_pct IS DISTINCT FROM NEW.vpf_pct THEN
    INSERT INTO public.statutory_compliance_history(employee_id, scheme, field, old_value, new_value, changed_by)
    VALUES (NEW.employee_id, 'PF', 'vpf_pct', to_jsonb(OLD.vpf_pct), to_jsonb(NEW.vpf_pct), actor);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_eps_statutory_history ON public.employee_payroll_settings;
CREATE TRIGGER trg_eps_statutory_history
  AFTER UPDATE ON public.employee_payroll_settings
  FOR EACH ROW EXECUTE FUNCTION public.log_statutory_changes();

-- 6) Seed initial ESI + PF versions (idempotent)
INSERT INTO public.statutory_config_versions (scheme, version, effective_from, is_active, config_json, notes)
SELECT 'ESI', 1, DATE '2024-01-01', true,
  jsonb_build_object(
    'employee_pct', 0.75,
    'employer_pct', 3.25,
    'salary_threshold_paise', 2100000,
    'calc_basis', 'GROSS'
  ),
  'Seeded default ESI 2024'
WHERE NOT EXISTS (SELECT 1 FROM public.statutory_config_versions WHERE scheme='ESI' AND version=1);

INSERT INTO public.statutory_config_versions (scheme, version, effective_from, is_active, config_json, notes)
SELECT 'PF', 1, DATE '2024-01-01', true,
  jsonb_build_object(
    'employee_pct', 12.0,
    'employer_pct', 12.0,
    'wage_ceiling_paise', 1500000,
    'pension_pct', 8.33,
    'vpf_max_pct', 88.0,
    'calc_basis', 'BASIC'
  ),
  'Seeded default PF 2024'
WHERE NOT EXISTS (SELECT 1 FROM public.statutory_config_versions WHERE scheme='PF' AND version=1);